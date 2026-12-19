import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient } from "@/storage/database/supabase-client";
import { requireAuth } from "@/lib/api-auth";
import { assertProjectAccess } from "@/lib/api-project-scope";
import { OSSStorage } from '@/lib/oss-storage';


// 用文件头魔数判定真实类型（不信任浏览器上报的 MIME）
function sniffMime(buffer: Buffer): string | null {
  const b = buffer;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length >= 6 && b.subarray(0, 6).toString('latin1').startsWith('GIF8')) return 'image/gif';
  if (b.length >= 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (b.length >= 5 && b.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return 'application/zip';
  if (b.length >= 8 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return 'application/ole';
  return null;
}

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp',
  'application/pdf': 'pdf', 'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

function isMimeConsistent(claimed: string, sniffed: string | null): boolean {
  if (sniffed === 'application/zip') return ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'].includes(claimed);
  if (sniffed === 'application/ole') return claimed === 'application/msword' || claimed === 'application/vnd.ms-excel';
  return sniffed === claimed;
}


function createStorage() {
  return new OSSStorage();
}

// 上传签证附件
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (!auth.ok) return auth.response;

    const formData = await request.formData();
    const file = formData.get("file") as File;
    const visaId = formData.get("visaId") as string;
    const shouldReplace = formData.get("replace") === "true";

    if (!file || !visaId) {
      return NextResponse.json(
        { error: "请选择文件和签证记录" },
        { status: 400 }
      );
    }

    // 项目范围校验：只能给自己有权限项目的签证上传附件
    {
      const supabase = getSupabaseClient();
      const { data: visaRow } = await supabase
        .from("visas")
        .select("project_id")
        .eq("id", Number(visaId))
        .maybeSingle();
      if (!visaRow) {
        return NextResponse.json({ error: "签证记录不存在" }, { status: 404 });
      }
      const access = await assertProjectAccess(supabase, auth.user, (visaRow as { project_id?: number }).project_id);
      if (!access.ok) return access.response;
    }

    // 验证文件大小（10MB）
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "文件大小不能超过10MB" },
        { status: 400 }
      );
    }

    // 验证文件类型
    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/gif",
      "image/webp",
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: "不支持的文件类型" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseClient();

    // 验证签证记录存在
    const { data: visa, error: visaError } = await supabase
      .from("visas")
      .select("id, project_id")
      .eq("id", visaId)
      .single();

    if (visaError || !visa) {
      return NextResponse.json(
        { error: "签证记录不存在" },
        { status: 404 }
      );
    }

    // 上传到对象存储
    const storage = createStorage();
    const buffer = Buffer.from(await file.arrayBuffer());

    // 魔数校验：防止伪造 MIME
    const sniffed = sniffMime(buffer);
    if (!isMimeConsistent(file.type, sniffed)) {
      return NextResponse.json({ error: '文件内容与类型不符，已拒绝上传' }, { status: 400 });
    }

    // 对象键使用随机名，避免原始文件名中的路径符号改写目录
    const ext = EXT_BY_MIME[file.type] || 'bin';
    const uniqueFileName = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
    
    // 使用 SDK 的 uploadFile 方法
    const actualFileKey = await storage.uploadFile({
      fileContent: buffer,
      fileName: `visa-attachments/${visaId}/${uniqueFileName}`,
      contentType: file.type,
    });

    // 保存附件记录
    const { data: attachment, error: insertError } = await supabase
      .from("visa_attachments")
      .insert({
        visa_id: visaId,
        file_name: file.name,
        file_key: actualFileKey,
        file_size: file.size,
        file_type: file.type,
        uploaded_by: auth.user.id,
      })
      .select()
      .single();

    if (insertError) {
      // 清理已上传的文件
      await storage.deleteFile({ fileKey: actualFileKey });
      return NextResponse.json(
        { error: "保存附件记录失败" },
        { status: 500 }
      );
    }

    if (shouldReplace) {
      const { data: oldAttachments } = await supabase
        .from("visa_attachments")
        .select("id,file_key")
        .eq("visa_id", visaId)
        .neq("id", attachment.id);

      if (oldAttachments && oldAttachments.length > 0) {
        for (const oldAttachment of oldAttachments) {
          if (oldAttachment.file_key) {
            await storage.deleteFile({ fileKey: oldAttachment.file_key }).catch((err) => {
              console.error("删除旧签证附件文件失败:", err);
            });
          }
        }

        await supabase
          .from("visa_attachments")
          .delete()
          .in("id", oldAttachments.map((item: { id: string | number }) => item.id));
      }
    }

    return NextResponse.json({
      success: true,
      data: attachment,
    });
  } catch (error) {
    console.error("上传签证附件失败:", error);
    return NextResponse.json(
      { error: "服务器错误" },
      { status: 500 }
    );
  }
}

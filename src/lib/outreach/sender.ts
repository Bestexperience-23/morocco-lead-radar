import "server-only";
import { getAppEnv } from "@/lib/config/env";
import { getLeadById, updateLeadOutreach } from "@/lib/db/repository";

export interface SendOutreachResult {
  readonly ok: boolean;
  readonly mode: "direct_api" | "launch_url";
  readonly launchUrl: string | null;
  readonly message: string;
}

export function buildWhatsappClickUrl(whatsappUrl: string, text: string): string {
  const separator = whatsappUrl.includes("?") ? "&" : "?";
  return `${whatsappUrl}${separator}text=${encodeURIComponent(text)}`;
}

export function buildMailtoUrl(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export async function dispatchLeadOutreach(params: {
  leadId: number;
  channel: "whatsapp" | "email";
  message: string;
  subject?: string;
}): Promise<SendOutreachResult> {
  const lead = getLeadById(params.leadId);
  if (!lead) {
    return {
      ok: false,
      mode: "launch_url",
      launchUrl: null,
      message: "الشركة غير موجودة في قاعدة البيانات."
    };
  }

  const env = getAppEnv();

  if (params.channel === "whatsapp") {
    if (!lead.whatsappUrl || !lead.whatsappE164) {
      return {
        ok: false,
        mode: "launch_url",
        launchUrl: null,
        message: "لا يوجد رقم واتساب صالح لهذه الشركة."
      };
    }

    if (
      env.whatsappCloudConfigured &&
      env.WHATSAPP_CLOUD_TOKEN &&
      env.WHATSAPP_PHONE_NUMBER_ID
    ) {
      try {
        const endpoint = `https://graph.facebook.com/v22.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.WHATSAPP_CLOUD_TOKEN}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: lead.whatsappE164.replace(/^\+/, ""),
            type: "text",
            text: { body: params.message }
          })
        });

        if (response.ok) {
          updateLeadOutreach(lead.id, {
            outreachStatus: "contacted",
            generatedMessage: params.message,
            logEntry: {
              channel: "whatsapp",
              recipient: lead.whatsappE164,
              messagePreview: params.message.slice(0, 200),
              status: "sent"
            }
          });

          return {
            ok: true,
            mode: "direct_api",
            launchUrl: null,
            message: `تم إرسال رسالة الواتساب مباشرة إلى ${lead.whatsappE164}.`
          };
        }
      } catch {
        // Fall through to click-to-chat URL
      }
    }

    const launchUrl = buildWhatsappClickUrl(lead.whatsappUrl, params.message);
    updateLeadOutreach(lead.id, {
      outreachStatus: "contacted",
      generatedMessage: params.message,
      logEntry: {
        channel: "whatsapp",
        recipient: lead.whatsappE164,
        messagePreview: params.message.slice(0, 200),
        status: "prepared"
      }
    });

    return {
      ok: true,
      mode: "launch_url",
      launchUrl,
      message: "تم تجهيز رابط الواتساب المباشر وتحديث حالة التواصل."
    };
  }

  // Email channel
  if (!lead.email) {
    return {
      ok: false,
      mode: "launch_url",
      launchUrl: null,
      message: "لا يوجد بريد إلكتروني مسجل لهذه الشركة."
    };
  }

  const emailSubject =
    params.subject?.trim() || `ملاحظات تقنية مهمة حول الحضور الرقمي لـ ${lead.name}`;

  if (env.smtpConfigured && env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.SMTP_FROM) {
    try {
      const nodemailer = await import("nodemailer");
      const transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS
        }
      });

      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: lead.email,
        subject: emailSubject,
        text: params.message
      });

      updateLeadOutreach(lead.id, {
        outreachStatus: "contacted",
        generatedMessage: params.message,
        logEntry: {
          channel: "email",
          recipient: lead.email,
          messagePreview: params.message.slice(0, 200),
          status: "sent"
        }
      });

      return {
        ok: true,
        mode: "direct_api",
        launchUrl: null,
        message: `تم إرسال البريد الإلكتروني مباشرة إلى ${lead.email}.`
      };
    } catch (err) {
      updateLeadOutreach(lead.id, {
        logEntry: {
          channel: "email",
          recipient: lead.email,
          messagePreview: params.message.slice(0, 200),
          status: "failed"
        }
      });
      return {
        ok: false,
        mode: "direct_api",
        launchUrl: null,
        message: `فشل إرسال SMTP: ${err instanceof Error ? err.message : String(err)}`
      };
    }
  }

  const launchUrl = buildMailtoUrl(lead.email, emailSubject, params.message);
  updateLeadOutreach(lead.id, {
    outreachStatus: "contacted",
    generatedMessage: params.message,
    logEntry: {
      channel: "email",
      recipient: lead.email,
      messagePreview: params.message.slice(0, 200),
      status: "prepared"
    }
  });

  return {
    ok: true,
    mode: "launch_url",
    launchUrl,
    message: "تم تجهيز رسالة البريد وتحديث حالة التواصل."
  };
}

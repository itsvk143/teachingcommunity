import nodemailer from 'nodemailer';
import { escapeHtml } from '@/lib/security';

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

interface VacancyData {
  jobTitle: string;
  companyName: string;
  vacancyCategory?: string;
  city?: string;
  state?: string;
  location?: string;
  jobType?: string;
  salary?: string;
  experience?: string;
  description?: string;
}

export async function sendVacancyNotificationEmail(
  vacancy: VacancyData,
  recipientEmails: string[]
) {
  if (!recipientEmails || recipientEmails.length === 0) return;

  const safeTitle = escapeHtml(vacancy.jobTitle);
  const safeCompany = escapeHtml(vacancy.companyName);
  const safeCategory = escapeHtml(vacancy.vacancyCategory || 'Teaching');
  const safeLocation = escapeHtml(
    `${vacancy.city ? vacancy.city + ', ' : ''}${vacancy.state || vacancy.location || ''}`
  );
  const safeJobType = escapeHtml(vacancy.jobType || '');
  const safeSalary = vacancy.salary ? escapeHtml(vacancy.salary) : '';
  const safeExperience = vacancy.experience ? escapeHtml(vacancy.experience) : '';
  const safeDescription = escapeHtml(vacancy.description || '');

  const subject = `New Vacancy Posted: ${String(vacancy.jobTitle || '').replace(/[\r\n]/g, ' ')} at ${String(vacancy.companyName || '').replace(/[\r\n]/g, ' ')}`;
  const htmlContent = `
    <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
      <h2 style="color: #2563eb;">New Vacancy Opportunity!</h2>
      <p>A new ${safeCategory} vacancy has been posted that might interest you.</p>
      
      <div style="background-color: #f3f4f6; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <h3 style="margin-top: 0; color: #1e40af;">${safeTitle}</h3>
        <p><strong>Institute/Company:</strong> ${safeCompany}</p>
        <p><strong>Location:</strong> ${safeLocation}</p>
        <p><strong>Job Type:</strong> ${safeJobType}</p>
        ${safeSalary ? `<p><strong>Salary:</strong> ${safeSalary}</p>` : ''}
        ${safeExperience ? `<p><strong>Experience Required:</strong> ${safeExperience}</p>` : ''}
        
        <div style="margin-top: 15px;">
          <strong>Description:</strong>
          <p style="white-space: pre-wrap;">${safeDescription}</p>
        </div>
      </div>
      
      <p>Login to your portal to view more details and apply.</p>
      <br/>
      <p>Best Regards,</p>
      <p><strong>Teaching Community Team</strong></p>
    </div>
  `;

  const chunkSize = 100;

  for (let i = 0; i < recipientEmails.length; i += chunkSize) {
    const chunk = recipientEmails.slice(i, i + chunkSize);

    const mailOptions = {
      from: `"Teaching Community" <${process.env.EMAIL_USER}>`,
      to: process.env.EMAIL_USER,
      bcc: chunk,
      subject,
      html: htmlContent,
    };

    try {
      await transporter.sendMail(mailOptions);
      console.log(`Sent vacancy notification chunk to ${chunk.length} recipients.`);
    } catch (error) {
      console.error('Error sending vacancy notification chunk:', error);
    }
  }
}

export interface TransactionalEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendTransactionalEmail({
  to,
  subject,
  html,
  text,
}: TransactionalEmailOptions): Promise<{ sent: boolean; skipped?: boolean; error?: string }> {
  const recipient = typeof to === 'string' ? to.trim().toLowerCase() : '';
  if (!recipient) {
    return { sent: false, error: 'Missing recipient email' };
  }

  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    return { sent: false, skipped: true };
  }

  const safeSubject = String(subject || '').replace(/[\r\n]/g, ' ').slice(0, 200);
  try {
    await transporter.sendMail({
      from: `"Teaching Community" <${process.env.EMAIL_USER}>`,
      to: recipient,
      subject: safeSubject,
      html,
      ...(text ? { text } : {}),
    });
    return { sent: true };
  } catch (error) {
    console.error('Transactional email send failed:', error instanceof Error ? error.message : 'error');
    return { sent: false, error: 'Email delivery failed' };
  }
}

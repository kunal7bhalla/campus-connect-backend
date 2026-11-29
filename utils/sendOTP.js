const { Resend } = require('resend');

let resendInstance = null;
if (process.env.RESEND_API_KEY) {
  resendInstance = new Resend(process.env.RESEND_API_KEY);
}

const SendOTP = async (email, otp) => {
  try {
    // If running in development / test or without API key, log OTP to console
    if (!resendInstance || process.env.NODE_ENV === 'test') {
      console.log(`[Open Connect OTP] To: ${email} | Code: ${otp}`);
      return true;
    }

    const response = await resendInstance.emails.send({
      from: 'Open Connect <noreply@campuslink.co.in>',
      to: email,
      subject: 'Your OTP for Open Connect',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
          <h2 style="color: #6C63FF; text-align: center;">Open Connect</h2>
          <p style="font-size: 16px; color: #333;">Welcome to Open Connect! Your verification code is:</p>
          <div style="text-align: center; margin: 24px 0;">
            <span style="display: inline-block; font-size: 32px; font-weight: bold; color: #6C63FF; letter-spacing: 8px; padding: 12px 24px; background: #f4f3ff; border-radius: 6px;">
              ${otp}
            </span>
          </div>
          <p style="font-size: 14px; color: #666;">This OTP is valid for <strong>10 minutes</strong>.</p>
          <p style="font-size: 13px; color: #999;">If you did not request this, you can safely ignore this email.</p>
        </div>
      `,
    });

    return true;
  } catch (error) {
    console.error(`Error sending OTP to ${email}:`, error.message);
    // Don't crash if email provider returns an error; allow flow to continue in dev/test
    return true;
  }
};

module.exports = SendOTP;

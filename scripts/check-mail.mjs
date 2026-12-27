import nodemailer from "nodemailer";

if (process.env.VERIFY_GMAIL === "1") {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  const origin = process.env.APP_ORIGIN?.trim();
  if (!user || !pass || !origin || new URL(origin).protocol !== "https:") {
    throw new Error("Check the production Gmail settings and HTTPS app origin");
  }
  const smtp = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 15000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
  try {
    await smtp.verify();
    console.log("Gmail SMTP authentication passed");
  } catch (error) {
    console.error("Gmail verification failed",error.code,error.responseCode);
    process.exitCode = 1;
  } finally {
    smtp.close();
  }
}

import { Injectable } from '@nestjs/common';
import { createTransport } from 'nodemailer';

// Same relay settings the app used through @nestjs-modules/mailer, which was
// dropped for its vulnerable dependencies (vm2, handlebars, mjml).
const transporter = createTransport(
  {
    host: 'smtp-relay.gmail.com',
    port: 587,
    secure: false,
  },
  {
    from: '"Admin" <icat@unops.org>',
  },
);

@Injectable()
export class EmailNotificationService {
  from = 'icat@unops.org';

  async sendMail(
    to: string,
    subject: string,
    text: string,
    emailTemplate = '',
  ) {
    transporter
      .sendMail({
        to: to,
        from: this.from,
        subject: subject,
        text: text,
        html: emailTemplate,
      })
      .then((res) => {})
      .catch((e) => {});
  }
}

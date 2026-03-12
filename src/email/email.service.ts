import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { Resend } from 'resend';
import { EnvironmentVariables } from '../config/config.types';
import { AppLogger } from '../logger/logger.service';

type TemplateName = 'password-reset' | 'welcome';

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
}

interface WelcomeEmailOptions {
  to: string;
  name: string;
}

interface PasswordResetEmailOptions {
  to: string;
  name: string;
  resetLink: string;
  expiresInMinutes: number;
}

@Injectable()
export class EmailService {
  private readonly resend: Resend;
  private readonly templateCache = new Map<TemplateName, string>();
  private readonly appConfig: EnvironmentVariables['app'];
  private readonly emailConfig: EnvironmentVariables['email'];

  constructor(
    private readonly configService: ConfigService<EnvironmentVariables, true>,
    private readonly logger: AppLogger,
  ) {
    this.appConfig =
      this.configService.getOrThrow<EnvironmentVariables['app']>('app');
    this.emailConfig =
      this.configService.getOrThrow<EnvironmentVariables['email']>('email');
    this.resend = new Resend(this.emailConfig.resendApiKey);
  }

  async sendWelcomeEmail(options: WelcomeEmailOptions): Promise<void> {
    const html = await this.renderTemplate('welcome', {
      appUrl: this.appConfig.url,
      name: options.name,
    });

    await this.sendEmail({
      to: options.to,
      subject: 'Welcome to AI Tutor',
      html,
    });
  }

  async sendPasswordResetEmail(
    options: PasswordResetEmailOptions,
  ): Promise<void> {
    const html = await this.renderTemplate('password-reset', {
      expiresInMinutes: `${options.expiresInMinutes}`,
      name: options.name,
      resetLink: options.resetLink,
    });

    await this.sendEmail({
      to: options.to,
      subject: 'Reset your AI Tutor password',
      html,
    });
  }

  private async sendEmail(options: SendEmailOptions): Promise<void> {
    if (this.appConfig.nodeEnv !== 'production') {
      this.logger.log('Email preview generated', EmailService.name, {
        subject: options.subject,
        to: options.to,
      });
      return;
    }

    try {
      await this.resend.emails.send({
        from: this.emailConfig.from,
        to: options.to,
        subject: options.subject,
        html: options.html,
      });
    } catch (error) {
      this.logger.error(
        'Failed to send transactional email',
        error instanceof Error ? error.stack : undefined,
        EmailService.name,
        {
          subject: options.subject,
          to: options.to,
        },
      );
      throw new InternalServerErrorException({
        code: 'EMAIL_SEND_FAILED',
        message: 'Failed to send email',
      });
    }
  }

  private async renderTemplate(
    templateName: TemplateName,
    variables: Record<string, string>,
  ): Promise<string> {
    const template = await this.getTemplate(templateName);

    return Object.entries(variables).reduce(
      (renderedTemplate, [key, value]) =>
        renderedTemplate.replace(
          new RegExp(`{{\\s*${this.escapeForRegExp(key)}\\s*}}`, 'g'),
          value,
        ),
      template,
    );
  }

  private async getTemplate(templateName: TemplateName): Promise<string> {
    const cachedTemplate = this.templateCache.get(templateName);
    if (cachedTemplate) {
      return cachedTemplate;
    }

    const templatePath = join(__dirname, 'templates', `${templateName}.html`);
    const template = await readFile(templatePath, 'utf8');

    this.templateCache.set(templateName, template);

    return template;
  }

  private escapeForRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}

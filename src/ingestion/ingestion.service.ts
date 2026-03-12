import { BadRequestException, Injectable } from '@nestjs/common';
import axios from 'axios';
import * as cheerio from 'cheerio';
import * as dns from 'dns/promises';
import * as net from 'net';
import { PDFParse } from 'pdf-parse';
import { ContentIngestionFailedException } from '../common/exceptions/content-ingestion-failed.exception';
import { InvalidUrlException } from '../common/exceptions/invalid-url.exception';
import { AppLogger } from '../logger/logger.service';

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 5;
const BLOCKED_HOSTNAME_SUFFIXES = ['.local', '.internal', '.localhost'];

@Injectable()
export class IngestionService {
  constructor(private readonly logger: AppLogger) {}

  async ingestFromUrl(url: string): Promise<string> {
    try {
      const response = await this.fetchWithRedirects<string>(url, 'text');
      return this.extractTextFromHtml(response);
    } catch (error) {
      this.logger.error(
        'Failed to ingest content from URL',
        error instanceof Error ? error.stack : undefined,
        IngestionService.name,
        {
          url,
        },
      );
      throw new ContentIngestionFailedException();
    }
  }

  async ingestFromPdfUrl(url: string): Promise<string> {
    try {
      const response = await this.fetchWithRedirects<ArrayBuffer | Uint8Array>(
        url,
        'arraybuffer',
      );
      const parser = new PDFParse({ data: this.toUint8Array(response) });
      try {
        const data = await parser.getText();
        return this.normalizeText(data.text);
      } finally {
        await parser.destroy();
      }
    } catch (error) {
      this.logger.error(
        'Failed to ingest content from PDF',
        error instanceof Error ? error.stack : undefined,
        IngestionService.name,
        {
          url,
        },
      );
      throw new ContentIngestionFailedException();
    }
  }

  private async assertSafeUrl(rawUrl: string): Promise<void> {
    let parsedUrl: URL;

    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      throw new InvalidUrlException('Invalid URL format');
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      throw new InvalidUrlException('Only HTTP and HTTPS URLs are allowed');
    }

    if (!parsedUrl.hostname) {
      throw new InvalidUrlException('Invalid URL hostname');
    }

    const hostname = parsedUrl.hostname.toLowerCase();

    if (
      hostname === 'localhost' ||
      BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
    ) {
      throw new InvalidUrlException(
        'Localhost and internal hostnames are not allowed',
      );
    }

    await this.ensurePublicAddress(hostname);
  }

  private async ensurePublicAddress(hostname: string): Promise<void> {
    if (net.isIP(hostname)) {
      if (this.isBlockedIp(hostname)) {
        throw new InvalidUrlException('Private IP ranges are not allowed');
      }

      return;
    }

    try {
      const results = await dns.lookup(hostname, { all: true });

      for (const result of results) {
        if (this.isBlockedIp(result.address)) {
          throw new InvalidUrlException('Private IP ranges are not allowed');
        }
      }
    } catch {
      throw new InvalidUrlException('Unable to resolve URL hostname');
    }
  }

  private isBlockedIp(ipAddress: string): boolean {
    if (net.isIPv4(ipAddress)) {
      return this.isBlockedIpv4(ipAddress);
    }

    return this.isBlockedIpv6(ipAddress);
  }

  private isBlockedIpv4(ipAddress: string): boolean {
    const octets = ipAddress.split('.').map((segment) => Number(segment));

    if (octets.length !== 4 || octets.some(Number.isNaN)) {
      return true;
    }

    const [first, second] = octets;

    if (first === 10) {
      return true;
    }

    if (first === 172 && second >= 16 && second <= 31) {
      return true;
    }

    if (first === 192 && second === 168) {
      return true;
    }

    if (first === 127) {
      return true;
    }

    if (first === 169 && second === 254) {
      return true;
    }

    if (first === 0) {
      return true;
    }

    return false;
  }

  private isBlockedIpv6(ipAddress: string): boolean {
    const normalized = ipAddress.toLowerCase();

    if (normalized === '::' || normalized === '::1') {
      return true;
    }

    if (normalized.startsWith('fc') || normalized.startsWith('fd')) {
      return true;
    }

    if (normalized.startsWith('fe80')) {
      return true;
    }

    if (normalized.startsWith('::ffff:')) {
      const ipv4 = normalized.replace('::ffff:', '');
      return this.isBlockedIpv4(ipv4);
    }

    return false;
  }

  private extractTextFromHtml(html: string): string {
    const $ = cheerio.load(html);

    $('script').remove();
    $('style').remove();
    $('noscript').remove();

    const text = $('body').text() || $.root().text();
    return this.normalizeText(text);
  }

  private normalizeText(text: string): string {
    const cleaned = text.replace(/\s+/g, ' ').trim();

    if (!cleaned) {
      throw new BadRequestException({
        code: 'EMPTY_INGESTED_TEXT',
        message: 'No usable text content found at the provided source',
      });
    }

    return cleaned;
  }

  private toUint8Array(payload: ArrayBuffer | Uint8Array): Uint8Array {
    if (payload instanceof Uint8Array) {
      return payload;
    }

    return new Uint8Array(payload);
  }

  private async fetchWithRedirects<T>(
    initialUrl: string,
    responseType: 'text' | 'arraybuffer',
  ): Promise<T> {
    let currentUrl = initialUrl;

    for (
      let redirectCount = 0;
      redirectCount <= MAX_REDIRECTS;
      redirectCount += 1
    ) {
      await this.assertSafeUrl(currentUrl);

      const response = await axios.get<T>(currentUrl, {
        timeout: REQUEST_TIMEOUT_MS,
        responseType,
        maxRedirects: 0,
        validateStatus: (status) => status >= 200 && status < 400,
      });

      if (response.status >= 300 && response.status < 400) {
        const headers = response.headers as Record<
          string,
          string | string[] | undefined
        >;
        const locationHeader = headers.location;
        const nextLocation = Array.isArray(locationHeader)
          ? locationHeader[0]
          : locationHeader;

        if (!nextLocation) {
          throw new InvalidUrlException('Redirect URL is missing');
        }

        currentUrl = new URL(nextLocation, currentUrl).toString();
        continue;
      }

      return response.data;
    }

    throw new InvalidUrlException('Too many redirects');
  }
}

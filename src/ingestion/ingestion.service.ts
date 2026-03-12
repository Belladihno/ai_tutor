import { BadRequestException, Injectable } from '@nestjs/common';
import axios from 'axios';
import * as cheerio from 'cheerio';
import * as dns from 'dns/promises';
import http from 'http';
import https from 'https';
import * as net from 'net';
import { PDFParse } from 'pdf-parse';
import { ContentIngestionFailedException } from '../common/exceptions/content-ingestion-failed.exception';
import { InvalidUrlException } from '../common/exceptions/invalid-url.exception';
import { AppLogger } from '../logger/logger.service';

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 5;
const MAX_HTML_BYTES = 5 * 1024 * 1024;
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const BLOCKED_HOSTNAME_SUFFIXES = ['.local', '.internal', '.localhost'];

interface ResolvedTarget {
  url: URL;
  address: string;
  family: 4 | 6;
}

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

  private async resolveSafeTarget(rawUrl: string): Promise<ResolvedTarget> {
    let parsedUrl: URL;

    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      throw new InvalidUrlException('Invalid URL format');
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      throw new InvalidUrlException('Only HTTP and HTTPS URLs are allowed');
    }

    if (parsedUrl.username || parsedUrl.password) {
      throw new InvalidUrlException('URL credentials are not allowed');
    }

    if (!parsedUrl.hostname) {
      throw new InvalidUrlException('Invalid URL hostname');
    }

    const hostname = parsedUrl.hostname.toLowerCase().replace(/\.$/, '');

    if (
      hostname === 'localhost' ||
      BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
    ) {
      throw new InvalidUrlException(
        'Localhost and internal hostnames are not allowed',
      );
    }

    const { address, family } = await this.resolvePublicAddress(hostname);

    return {
      url: parsedUrl,
      address,
      family,
    };
  }

  private async resolvePublicAddress(
    hostname: string,
  ): Promise<{ address: string; family: 4 | 6 }> {
    const ipVersion = net.isIP(hostname);

    if (ipVersion) {
      if (this.isBlockedIp(hostname)) {
        throw new InvalidUrlException('Private IP ranges are not allowed');
      }

      return {
        address: hostname,
        family: ipVersion as 4 | 6,
      };
    }

    try {
      const results = await dns.lookup(hostname, { all: true, verbatim: true });

      for (const result of results) {
        if (!this.isBlockedIp(result.address)) {
          return {
            address: result.address,
            family: result.family as 4 | 6,
          };
        }
      }
    } catch (error) {
      this.logger.warn('Failed to resolve hostname', IngestionService.name, {
        hostname,
        error: error instanceof Error ? error.message : undefined,
      });
    }

    throw new InvalidUrlException('Unable to resolve a public hostname');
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

    if (octets.some((octet) => octet < 0 || octet > 255)) {
      return true;
    }

    const toNumber =
      ((octets[0] * 256 + octets[1]) * 256 + octets[2]) * 256 + octets[3];

    const ranges: Array<[number, number]> = [
      [0x00000000, 0x00ffffff], // 0.0.0.0/8
      [0x0a000000, 0x0affffff], // 10.0.0.0/8
      [0x64400000, 0x647fffff], // 100.64.0.0/10
      [0x7f000000, 0x7fffffff], // 127.0.0.0/8
      [0xa9fe0000, 0xa9feffff], // 169.254.0.0/16
      [0xac100000, 0xac1fffff], // 172.16.0.0/12
      [0xc0000000, 0xc00000ff], // 192.0.0.0/24
      [0xc0000200, 0xc00002ff], // 192.0.2.0/24
      [0xc0586300, 0xc05863ff], // 192.88.99.0/24
      [0xc0a80000, 0xc0a8ffff], // 192.168.0.0/16
      [0xc6120000, 0xc613ffff], // 198.18.0.0/15
      [0xc6336400, 0xc63364ff], // 198.51.100.0/24
      [0xcb007100, 0xcb0071ff], // 203.0.113.0/24
      [0xe0000000, 0xefffffff], // 224.0.0.0/4
      [0xf0000000, 0xffffffff], // 240.0.0.0/4
    ];

    return ranges.some(([start, end]) => toNumber >= start && toNumber <= end);
  }

  private isBlockedIpv6(ipAddress: string): boolean {
    const bytes = this.parseIpv6(ipAddress);
    if (!bytes) {
      return true;
    }

    const isAllZeros = bytes.every((byte) => byte === 0);
    if (isAllZeros) {
      return true;
    }

    const isLoopback =
      bytes.slice(0, 15).every((byte) => byte === 0) && bytes[15] === 1;
    if (isLoopback) {
      return true;
    }

    const isUniqueLocal = (bytes[0] & 0xfe) === 0xfc;
    if (isUniqueLocal) {
      return true;
    }

    const isLinkLocal = bytes[0] === 0xfe && (bytes[1] & 0xc0) === 0x80;
    if (isLinkLocal) {
      return true;
    }

    const isSiteLocal = bytes[0] === 0xfe && (bytes[1] & 0xc0) === 0xc0;
    if (isSiteLocal) {
      return true;
    }

    const isDocumentation =
      bytes[0] === 0x20 &&
      bytes[1] === 0x01 &&
      bytes[2] === 0x0d &&
      bytes[3] === 0xb8;
    if (isDocumentation) {
      return true;
    }

    const isIpv4Mapped =
      bytes.slice(0, 10).every((byte) => byte === 0) &&
      bytes[10] === 0xff &&
      bytes[11] === 0xff;
    if (isIpv4Mapped) {
      const ipv4 = `${bytes[12]}.${bytes[13]}.${bytes[14]}.${bytes[15]}`;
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
      const { url, address, family } = await this.resolveSafeTarget(currentUrl);
      const { httpAgent, httpsAgent } = this.buildAgents(address, family);
      const maxBytes =
        responseType === 'arraybuffer' ? MAX_PDF_BYTES : MAX_HTML_BYTES;

      const response = await axios.get<T>(url.toString(), {
        timeout: REQUEST_TIMEOUT_MS,
        responseType,
        maxRedirects: 0,
        maxContentLength: maxBytes,
        maxBodyLength: maxBytes,
        httpAgent,
        httpsAgent,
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

  private buildAgents(
    address: string,
    family: 4 | 6,
  ): { httpAgent: http.Agent; httpsAgent: https.Agent } {
    const lookup = (
      _hostname: string,
      _options: unknown,
      callback: (
        error: NodeJS.ErrnoException | null,
        ip: string,
        family: number,
      ) => void,
    ) => {
      callback(null, address, family);
    };

    return {
      httpAgent: new http.Agent({ lookup }),
      httpsAgent: new https.Agent({ lookup }),
    };
  }

  private parseIpv6(ipAddress: string): Uint8Array | null {
    const normalized = ipAddress.toLowerCase();
    const parts = normalized.split('::');

    if (parts.length > 2) {
      return null;
    }

    const left = parts[0] ? parts[0].split(':') : [];
    const right = parts[1] ? parts[1].split(':') : [];

    const expandIpv4 = (segment: string): string[] | null => {
      if (!segment.includes('.')) {
        return [segment];
      }

      const octets = segment.split('.').map((value) => Number(value));
      if (octets.length !== 4 || octets.some(Number.isNaN)) {
        return null;
      }

      if (octets.some((octet) => octet < 0 || octet > 255)) {
        return null;
      }

      const high = (octets[0] << 8) | octets[1];
      const low = (octets[2] << 8) | octets[3];
      return [high.toString(16), low.toString(16)];
    };

    const leftExpanded: string[] = [];
    for (const segment of left) {
      if (!segment) {
        continue;
      }
      const expanded = expandIpv4(segment);
      if (!expanded) {
        return null;
      }
      leftExpanded.push(...expanded);
    }

    const rightExpanded: string[] = [];
    for (const segment of right) {
      if (!segment) {
        continue;
      }
      const expanded = expandIpv4(segment);
      if (!expanded) {
        return null;
      }
      rightExpanded.push(...expanded);
    }

    const totalSegments = leftExpanded.length + rightExpanded.length;
    if (totalSegments > 8) {
      return null;
    }

    const missing = parts.length === 2 ? 8 - totalSegments : 0;
    if (parts.length === 1 && totalSegments !== 8) {
      return null;
    }

    const filler = Array.from({ length: missing }, () => '0');
    const segments = [...leftExpanded, ...filler, ...rightExpanded];

    if (segments.length !== 8) {
      return null;
    }

    const bytes = new Uint8Array(16);
    for (let i = 0; i < segments.length; i += 1) {
      const value = Number.parseInt(segments[i], 16);
      if (Number.isNaN(value) || value < 0 || value > 0xffff) {
        return null;
      }
      bytes[i * 2] = (value >> 8) & 0xff;
      bytes[i * 2 + 1] = value & 0xff;
    }

    return bytes;
  }
}

import type { PayloadRequest, Plugin } from 'payload'
export interface WriteAltOptions {
  collection: string;
  altField?: string;
  assetOrigins?: string[];
  optimization?: boolean;
  canUse?: (req: PayloadRequest) => boolean | Promise<boolean>;
}
export function writeAlt(options: WriteAltOptions): Plugin;

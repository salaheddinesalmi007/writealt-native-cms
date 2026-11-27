import type { PluginOptions } from 'sanity'
export interface SanityWriteAltOptions {
  fields: { type: string; field: string; altField?: string }[];
  relayPath?: string;
}
export function writeAlt(options: SanityWriteAltOptions): PluginOptions;

export interface StudioRelayOptions {
  origin: string;
  projectId: string;
  dataset: string;
  verifyRequest: (request: Request) => boolean | Promise<boolean>;
}
export function createWriteAltStudioRelay(options: StudioRelayOptions): (request: Request) => Promise<Response>;

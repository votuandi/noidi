export interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export function s3ConfigFromEnv(env?: Record<string, string | undefined>): S3Config;

export function signS3Request(opts: {
  config: S3Config;
  method: "GET" | "PUT" | "DELETE";
  key: string;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  payloadHash: string;
  now?: Date;
}): { url: string; headers: Record<string, string> };

export function s3PutObject(
  config: S3Config,
  key: string,
  data: Uint8Array,
  contentType: string,
  opts?: { overwrite?: boolean; fetchImpl?: typeof fetch },
): Promise<void>;

export function s3DeleteObject(
  config: S3Config,
  key: string,
  opts?: { fetchImpl?: typeof fetch },
): Promise<void>;

export function s3GetObjectResponse(
  config: S3Config,
  key: string,
  opts: {
    rangeHeader: string | null;
    cacheControl: string;
    contentType: string;
    fetchImpl?: typeof fetch;
  },
): Promise<Response>;

export function s3GetObjectBytes(
  config: S3Config,
  key: string,
  opts?: { fetchImpl?: typeof fetch },
): Promise<Uint8Array | null>;

export function s3ListObjects(
  config: S3Config,
  prefix: string,
  opts?: { fetchImpl?: typeof fetch },
): Promise<string[]>;

import type { GjsBuilderOptions } from './editor';

export interface ModuleInfo {
  id: number;
  title: string;
  module: string;
  position: string;
  published: boolean;
  access: string;
  language: string;
  /** The module's own "Module Style", which overrides a placement's chrome. */
  style: string;
}

export interface ModulesData {
  modules: ModuleInfo[];
  positions: string[];
  chromes: string[];
}

export interface PreviewResult {
  html: string;
  styles: string[];
  inlineStyles: string[];
}

export interface FormInfo {
  id: number;
  title: string;
  published: boolean;
}

export interface PreviewRequest {
  type: 'module' | 'position' | 'form';
  id?: number;
  position?: string;
  chrome: string;
  showtitle?: string;
}

/** The builder's server endpoints (docs/09). Admin endpoints use the session and X-CSRF-Token. */
export class JoomlaApi {
  constructor(private readonly opts: GjsBuilderOptions) {}

  async modules(): Promise<ModulesData> {
    return this.adminGet<ModulesData>(this.opts.endpoints.modules);
  }

  async forms(): Promise<FormInfo[]> {
    return this.adminGet<FormInfo[]>(this.opts.endpoints.forms);
  }

  async preview(req: PreviewRequest): Promise<PreviewResult> {
    const params = new URLSearchParams({
      type: req.type,
      id: String(req.id ?? 0),
      position: req.position ?? '',
      chrome: req.chrome,
      showtitle: req.showtitle ?? 'inherit',
      lang: currentLanguage(this.opts),
    });
    const { token } = await this.adminGet<{ token: string }>(`${this.opts.endpoints.sign}&${params}`);

    const body = new FormData();
    body.set('token', token);
    const res = await fetch(this.opts.endpoints.preview, { method: 'POST', body, credentials: 'same-origin' });
    return unwrap<PreviewResult>(res);
  }

  private async adminGet<T>(url: string): Promise<T> {
    const res = await fetch(url, {
      headers: { 'X-CSRF-Token': this.opts.token, Accept: 'application/json' },
      credentials: 'same-origin',
    });
    return unwrap<T>(res);
  }
}

async function unwrap<T>(res: Response): Promise<T> {
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.success === false) {
    throw new Error(json?.message || `HTTP ${res.status}`);
  }
  return json.data as T;
}

/** The article's language field when there is one, else what the server passed. */
function currentLanguage(opts: GjsBuilderOptions): string {
  const field = document.getElementById('jform_language') as HTMLSelectElement | null;
  return field?.value || opts.language || '*';
}

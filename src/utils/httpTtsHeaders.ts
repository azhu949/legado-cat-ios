/** 手动编辑、规则导入和播放共用相同的请求头格式。 */
export function parseHttpTtsHeaders(raw: string | Record<string, unknown>): Record<string, string> {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return {};
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('请求头需要是 JSON 对象，例如 {"Authorization":"Bearer ..."}');
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('请求头需要是 JSON 对象，例如 {"Authorization":"Bearer ..."}');
  }

  const headers: Record<string, string> = {};

  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (
      !key.trim() ||
      /[\r\n]/.test(key) ||
      (typeof value !== 'string' && typeof value !== 'number') ||
      /[\r\n]/.test(String(value))
    ) {
      throw new Error('请求头需要有效的名称，值必须是单行字符串或数字。');
    }
    headers[key] = String(value);
  }

  return headers;
}

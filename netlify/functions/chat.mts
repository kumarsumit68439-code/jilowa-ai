import * as h from '../../api/chat';
export default (req: Request) => (h as any)[req.method]?.(req) ?? new Response(null, { status: 405 });
export const config = { path: '/api/chat' };

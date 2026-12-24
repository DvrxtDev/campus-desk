import { handleDesk } from "./desk.js";
import handler from "vinext/server/fetch-handler";

const worker = {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    if (new URL(request.url).pathname.startsWith("/api/")) {
      return handleDesk(request, env.DB, env.BUCKET, import.meta.env.DEV);
    }
    return handler.fetch(request, env, ctx);
  },
};

export default worker;

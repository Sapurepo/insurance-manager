import { createBffHandler } from "@insurance/api";

const forward = createBffHandler(
  process.env.API_URL ?? "http://localhost:4000",
);

export {
  forward as GET,
  forward as POST,
  forward as PUT,
  forward as PATCH,
  forward as DELETE,
};

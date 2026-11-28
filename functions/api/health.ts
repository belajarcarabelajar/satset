import type { DbPort } from "../../server/db/port";
import { health } from "../../server/health";

interface Env {
  DB: DbPort;
}

export const onRequestGet: PagesFunction<Env> = ({ env }) => health(env.DB);

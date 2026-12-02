import {
  Global,
  Inject,
  Injectable,
  Module,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { ENV, type Env } from "../config/env.js";
import * as schema from "./schema.js";

export const DB = Symbol("DB");
export type Database = NodePgDatabase<typeof schema> & { $client: Pool };

@Injectable()
class DatabaseShutdown implements OnApplicationShutdown {
  constructor(@Inject(DB) private readonly db: Database) {}

  async onApplicationShutdown() {
    await this.db.$client.end();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: DB,
      inject: [ENV],
      useFactory: (env: Env) =>
        drizzle({
          client: new Pool({ connectionString: env.DATABASE_URL }),
          schema,
        }),
    },
    DatabaseShutdown,
  ],
  exports: [DB],
})
export class DatabaseModule {}

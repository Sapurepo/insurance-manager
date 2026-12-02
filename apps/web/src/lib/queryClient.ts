import { createQueryClient as create } from "@insurance/api";

import { toast } from "@insurance/ui";

// 앱별 wiring: mutation 실패 메시지를 토스트로 표면화한다.
export const createQueryClient = () =>
  create({ onMutationError: (message) => toast.error(message) });

import { type Book, emptyBook, parseBook } from "./book";
import { assertNoLoss, mergeBooks } from "./merge";

/** 드라이브 파일 하나(보험관리툴/data.json)에 대한 최소 연산. 실제 구현은 driveFiles.ts. */
export interface BookFile {
  /** 파일이 아직 없으면 text·version 모두 null. */
  read(): Promise<{ text: string | null; version: string | null }>;
  version(): Promise<string | null>;
  /** 저장 후 새 버전을 돌려준다. */
  write(text: string): Promise<string>;
  /** 덮어쓰기 전 하루 한 번 백업. */
  backupDaily(): Promise<void>;
}

/**
 * 드라이브와 장부를 맞춘다.
 * 저장 직전 버전이 바뀌었으면(다른 기기가 저장) 다시 읽어 합친 뒤 저장한다.
 * ponytail: 버전 확인과 쓰기 사이 몇백 ms 동안 다른 기기가 쓰면 그쪽 변경이 덮인다(Drive 는 조건부 쓰기 없음).
 * 두 기기 동시 편집이 잦아지면 쓰기 직후 버전을 다시 보고 어긋나면 한 번 더 합쳐 쓰는 방식으로 올린다.
 */
export class BookSync {
  private knownVersion: string | null = null;
  private lastRemote: Book = emptyBook();

  constructor(private readonly file: BookFile) {}

  async open(): Promise<Book> {
    const { text, version } = await this.file.read();
    this.lastRemote = text === null ? emptyBook() : parseBook(text);
    this.knownVersion = version;
    return this.lastRemote;
  }

  /** 합쳐서 실제로 저장된 장부를 돌려준다(화면은 이것으로 바꿔 그린다). */
  async save(local: Book): Promise<Book> {
    let next = local;
    const current = await this.file.version();
    if (current !== this.knownVersion) {
      const { text } = await this.file.read();
      this.lastRemote = text === null ? emptyBook() : parseBook(text);
      next = mergeBooks(local, this.lastRemote);
    }
    assertNoLoss(this.lastRemote, next);
    if (this.knownVersion !== null) await this.file.backupDaily();
    this.knownVersion = await this.file.write(JSON.stringify(next));
    this.lastRemote = next;
    return next;
  }
}

// 고객 링크 암호화 — 브라우저에서 AES-GCM(256)으로 잠근다. 열쇠는 링크의 `#` 뒤에만 실려 서버로 가지 않는다.

const toB64 = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const fromB64 = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  );

const IV_BYTES = 12;

/** 값을 잠가 { cipher: base64url(iv+암호문), key: base64url(열쇠) } 로 돌려준다. */
export async function seal(value: unknown) {
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(JSON.stringify(value)),
    ),
  );
  const packed = new Uint8Array(IV_BYTES + sealed.length);
  packed.set(iv);
  packed.set(sealed, IV_BYTES);
  return {
    cipher: toB64(packed),
    key: toB64(new Uint8Array(await crypto.subtle.exportKey("raw", key))),
  };
}

/** 열쇠가 틀리거나 내용이 바뀌었으면 던진다. */
export async function unseal(cipher: string, key: string): Promise<unknown> {
  const packed = fromB64(cipher);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: packed.slice(0, IV_BYTES) },
    await crypto.subtle.importKey("raw", fromB64(key), "AES-GCM", false, [
      "decrypt",
    ]),
    packed.slice(IV_BYTES),
  );
  return JSON.parse(new TextDecoder().decode(plain));
}

import assert from "node:assert/strict";
import { test } from "node:test";
import { idDoVideo } from "./video-link.ts";

test("acha o ID do vídeo nos formatos de link do YouTube", () => {
  const id = "5N90rhSzfvE";
  for (const link of [
    id,
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtube.com/watch?v=${id}&t=120s`,
    `youtube.com/watch?v=${id}`,
    `https://youtu.be/${id}?si=abc`,
    `https://www.youtube.com/live/${id}?feature=share`,
    `https://m.youtube.com/watch?v=${id}`,
    `https://studio.youtube.com/video/${id}/livestreaming`,
    `https://www.youtube.com/shorts/${id}`,
    `  https://youtu.be/${id}  `,
  ]) {
    assert.equal(idDoVideo(link), id, link);
  }
});

test("recusa o que não é link de vídeo do YouTube", () => {
  for (const link of ["", "abc", "https://vimeo.com/123456789", "https://www.youtube.com/@souteacherana", "https://youtube.com.evil.com/watch?v=5N90rhSzfvE", "https://youtu.be/curto"]) {
    assert.equal(idDoVideo(link), null, link);
  }
});

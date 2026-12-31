import { expect, test } from "vitest";
import { printLayout } from "./print-minutes.mts";

test("print only inert text and table structure, never copy source resources", () => {
  const html = printLayout(
    Buffer.from(`<base href="https://example.invalid">
 <style>@import "leak";</style><script>leak()</script>
 <iframe src="leak"></iframe><svg onload="leak()"><text>leak</text></svg>
 <table onclick="leak()"><tr><td colspan="2" style="background:url(leak)">
 <a href="javascript:leak()">Test &amp; example</a><br>
 &lt;script&gt;literal&lt;/script&gt;</td></tr></table>
 <img src="file:///leak"><input value="leak"><p hidden>leak</p>`),
  );
  expect(html).not.toMatch(/leak|<script|<iframe|<img|javascript:|example\.invalid/);
  expect(html).toContain('<td colspan="2">');
  expect(html).toContain("Test &amp; example");
  expect(html).toContain("&lt;script&gt;literal&lt;/script&gt;");
  expect(html).toContain("default-src 'none'");
});
test("reject blank, corrupted, deeply nested and oversized input", () => {
  for (const input of [
    Buffer.from("<script>ignored</script>"),
    Buffer.from([255]),
    Buffer.from("<div>".repeat(90) + "too deep"),
    Buffer.alloc(4 * 1024 * 1024 + 1),
  ])
    expect(() => printLayout(input)).toThrow();
});

test("print preserves explicit list numbering without copying arbitrary attributes", () => {
  const html = printLayout(
    Buffer.from(
      '<ol start="12" reversed type="A" onclick="ignored"><li>First</li><li value="7" style="color:red">Second</li></ol>',
    ),
  );
  expect(html).toContain(
    '<ol start="12" reversed type="A"><li>First</li><li value="7">Second</li></ol>',
  );
  expect(html).not.toMatch(/onclick|color:red/);
  expect(() => printLayout(Buffer.from('<ol start="invalid"><li>Item</li></ol>'))).toThrow();
});

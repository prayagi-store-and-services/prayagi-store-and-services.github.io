import io

PRELUDE = '''/**
 * Token form download for the customer token page - 15 Dec 2026.
 * After a token is issued the customer gets the CM-KAMAL intake form as a PDF
 * (token number, name and the registered mobile printed on it) and the page
 * tells them to bring it to the centre. A second, clearly marked EXAMPLE form
 * is shown on the page. A warning above the mobile field tells the customer to
 * use the Aadhaar-linked number.
 *
 * Nothing existing is edited: doGet is wrapped and the page is patched in place,
 * so whichever customer page is live (plain or OTP) gets the same block.
 * The PDF is drawn and assembled in the customer's own browser: no Drive scope,
 * no extra service, and Hindi text uses the phone's own font.
 */
var ZZ_FORM_MARK = 'zzform-block';

var zzPrevDoGet_ = (typeof doGet === 'function') ? doGet : null;

doGet = function (e) {
  var p = (e && e.parameter) || {};
  if (p.page === 'list' || p.page === 'json') return zzPrevDoGet_ ? zzPrevDoGet_(e) : null;
  var out = zzPrevDoGet_ ? zzPrevDoGet_(e) : null;
  if (!out) return out;
  try {
    var html = out.getContent();
    if (html.indexOf(ZZ_FORM_MARK) < 0 && html.indexOf('</body>') >= 0) {
      html = html.replace('</body>', zzFormBlock_() + '</body>');
    }
    var fresh = HtmlService.createHtmlOutput(html);
    try { var t = out.getTitle(); if (t) fresh.setTitle(t); } catch (e1) {}
    try { fresh.addMetaTag('viewport', 'width=device-width, initial-scale=1'); } catch (e2) {}
    try { fresh.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL); } catch (e3) {}
    return fresh;
  } catch (err) {
    return out;
  }
};

function zzFormBlock_() {
  return '<div id="' + ZZ_FORM_MARK + '"></div>\\n' + ZZ_BLOCK_HTML;
}

'''

def lines(js):
    out = []
    for ln in js.split('\n'):
        out.append("  + '" + ln.replace('\\', '\\\\').replace("'", "\\'") + "\\n'")
    return '\n'.join(out)

css = io.open('/tmp/w/zzform.css', encoding='utf-8').read().rstrip('\n')
js = io.open('/tmp/w/zzform.js', encoding='utf-8').read().rstrip('\n')
panel = io.open('/tmp/w/zzpanel.html', encoding='utf-8').read().rstrip('\n')

body = ("var ZZ_BLOCK_HTML = '<style>\\n'\n"
        + lines(css) + "\n"
        + "  + '</style>\\n'\n"
        + "  + '<script>\\n'\n"
        + lines(js) + "\n"
        + "  + '</script>\\n'\n"
        + lines(panel) + ";\n")

io.open('/tmp/w/zz-form.gs', 'w', encoding='utf-8').write(PRELUDE + body)
print('wrote zz-form.gs', len(PRELUDE + body))

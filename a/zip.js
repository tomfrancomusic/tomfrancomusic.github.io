/* "Whole release" download: the zip is built in the visitor's browser from the files
   already on the site (stored, no compression), so the site does not have to host zips. */
(function () {
  var T = new Uint32Array(256);
  for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

  function header(sig, fields) {            // fields: [bytes, value] pairs, little endian
    var len = 4; fields.forEach(function (f) { len += f[0]; });
    var b = new DataView(new ArrayBuffer(len)), o = 4; b.setUint32(0, sig, true);
    fields.forEach(function (f) { if (f[0] === 2) b.setUint16(o, f[1], true); else b.setUint32(o, f[1], true); o += f[0]; });
    return new Uint8Array(b.buffer);
  }

  function buildZip(entries) {               // entries: [{name, data(Uint8Array)}]
    var enc = new TextEncoder(), parts = [], central = [], offset = 0, TIME = 0, DATE = (46 << 9) | (12 << 5) | 13; // 2026-12-13
    entries.forEach(function (e) {
      var name = enc.encode(e.name), crc = crc32(e.data), size = e.data.length;
      var common = [[2, 20], [2, 0x0800], [2, 0], [2, TIME], [2, DATE], [4, crc], [4, size], [4, size], [2, name.length]];
      var local = header(0x04034b50, common.concat([[2, 0]]));
      parts.push(local, name, e.data);
      central.push(header(0x02014b50, [[2, 20]].concat(common, [[2, 0], [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]])), name);
      offset += local.length + name.length + size;
    });
    var cdSize = central.reduce(function (s, p) { return s + p.length; }, 0);
    var end = header(0x06054b50, [[2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, cdSize], [4, offset], [2, 0]]);
    return new Blob(parts.concat(central, [end]), { type: 'application/zip' });
  }

  document.querySelectorAll('a.zipall').forEach(function (btn) {
    var label = btn.innerHTML, busy = false;
    btn.addEventListener('click', function (ev) {
      ev.preventDefault(); if (busy) return; busy = true;
      var files = JSON.parse(btn.dataset.files), entries = [], i = 0;
      function next() {
        if (i === files.length) {
          var url = URL.createObjectURL(buildZip(entries)), a = document.createElement('a');
          a.href = url; a.download = btn.dataset.name; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
          btn.innerHTML = label; busy = false; return;
        }
        var f = files[i];
        btn.textContent = 'Preparing ' + (i + 1) + '/' + files.length + '…';
        fetch(f.url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
          .then(function (buf) { entries.push({ name: f.name, data: new Uint8Array(buf) }); i++; next(); })
          .catch(function () { btn.textContent = 'Download failed, try track by track'; busy = false; setTimeout(function () { btn.innerHTML = label; }, 4000); });
      }
      next();
    });
  });
})();

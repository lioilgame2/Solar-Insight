#!/usr/bin/env node
// Copies deye-sync.ps1 into app.html (<script type="text/plain" id="deyeSyncPs1">), which is what the app's
// "download script" button hands out. Edit deye-sync.ps1 only, then run this; tools/check.js fails if the two differ.
//   node tools/embed-ps1.js [--app app.html] [--ps1 deye-sync.ps1]
'use strict'
const fs = require('fs'), path = require('path')
const args = process.argv.slice(2)
const opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null }
const ROOT = path.join(__dirname, '..')
const APP = path.resolve(opt('app') || path.join(ROOT, 'app.html')), PS1 = path.resolve(opt('ps1') || path.join(ROOT, 'deye-sync.ps1'))

const ps1 = fs.readFileSync(PS1, 'utf8').replace(/^﻿/, '').replace(/\r\n/g, '\n').trim()
if (/<\/script/i.test(ps1)) throw new Error('deye-sync.ps1 contains "</script" and cannot be embedded in HTML')
const html = fs.readFileSync(APP, 'utf8')
const open = '<script type="text/plain" id="deyeSyncPs1">'
const a = html.indexOf(open), b = html.indexOf('</script>', a)
if (a < 0 || b < 0) throw new Error('embedded script block not found in ' + APP)
const nl = html.includes('\r\n') ? '\r\n' : '\n'
const next = html.slice(0, a + open.length) + nl + ps1.split('\n').join(nl) + nl + html.slice(b)
if (next === html) console.log('embedded script already up to date')
else { fs.writeFileSync(APP, next); console.log('embedded deye-sync.ps1 into ' + path.basename(APP)) }

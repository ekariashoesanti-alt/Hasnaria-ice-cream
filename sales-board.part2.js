v class="sb-period">' +
      '<div class="sb-cal">' +
      '<label><span>Bulan</span><select id="sbMonth" data-month-filter="sales">' + monthOpts + '</select></label>' +
      '<span>' + esc(active.start) + ' s/d ' + esc(active.end) + ' · ' + ar.length + ' hari aktif</span>' +
      '</div>' +
      '<div class="sb-toggle">' +
      ['daily', 'weekly'].map(function (m) {
        var t = m === 'daily' ? 'Harian' : 'Mingguan';
        return '<button type="button" class="' + (STATE.mode === m ? 'on' : '') + '" data-mode="' + m + '">' + t + '</button>';
      }).join('') +
      '</div>' +
      '</div>';

    // Interactive Slice Alert Banner
    if (STATE.slice) {
      var sliceTypeLabel = STATE.slice.type === 'day' ? 'Harian' : (STATE.slice.type === 'week' ? 'Mingguan' : 'Bulanan');
      html += '<div class="sb-slice-alert">' +
        '<div class="sb-slice-info">' +
        '<span class="sb-slice-badge">⚡ Slice Aktif</span>' +
        '<span>Menampilkan data <b>' + sliceTypeLabel + '</b>: <b>' + esc(STATE.slice.label) + '</b> (' + slicedRows.length + ' hari)</span>' +
        '</div>' +
        '<button type="button" class="sb-slice-reset" id="sbResetSlice">✕ Tampilkan Semua ' + (STATE.mode === 'daily' ? 'Hari' : (STATE.mode === 'weekly' ? 'Minggu' : 'Bulan')) + '</button>' +
        '</div>';
    }

    // KPIs — year mode uses year-appropriate compare text (not "vs bulan lalu")
    function kpiCmpSub(curr, prevVal) {
      if (STATE.mode === 'monthly' && !pStats.days) return vsLab;
      var pct = percent(curr, prevVal);
      if (STATE.mode === 'monthly' && pct === 'Baru' && !pStats.days) return vsLab;
      return pct + ' ' + vsLab;
    }
    html += '<div class="sb-kpis">' +
      kpiCard('Omzet Terpilih', money(aStats.omzet), kpiCmpSub(aStats.omzet, pStats.omzet), pctClass(aStats.omzet, pStats.omzet)) +
      kpiCard('Jumlah Transaksi', aStats.trx.toLocaleString('id-ID'), kpiCmpSub(aStats.trx, pStats.trx), pctClass(aStats.trx, pStats.trx)) +
      kpiCard('ATV / Rata-rata Struk', money(aStats.atv), kpiCmpSub(aStats.atv, pStats.atv), pctClass(aStats.atv, pStats.atv)) +
      kpiCard('Produk Terjual (Qty)', totalSkuQty ? (totalSkuQty.toLocaleString('id-ID') + ' pcs') : (aStats.days + ' hari'), totalSkuQty ? (allSkus.length + ' SKU terdaftar') : (STATE.mode === 'monthly' ? ('Akumulasi tahun ' + (yearKey || 'terpilih')) : ('pembanding: ' + pStats.days + ' hari')), '') +
      '</div>';

    // Main Grid: Trend Chart on Left, Stack of Top Seller & Worst Performer on Right
    var skuSubLab = STATE.slice ? ('Slice: ' + STATE.slice.label) : (STATE.mode === 'daily' ? 'Bulan terpilih' : (STATE.mode === 'weekly' ? 'Bulan terpilih' : 'Akumulasi tahun ' + (STATE.viewMonth ? STATE.viewMonth.slice(0,4) : 'terpilih')));

    html += '<div class="sb-grid-main">' +
      '<section class="sb-card sb-trend">' +
      '<div class="sb-card-head">' +
      '<div>' +
      '<h3>Tren Omzet ' + (STATE.mode === 'daily' ? 'Harian' : (STATE.mode === 'weekly' ? 'Mingguan' : 'Tahunan')) + '</h3>' +
      '<span>' + esc(trendLab) + '</span>' +
      '</div>' +
      '</div>' +
      renderChart(trendData) +
      '</section>' +
      '<div class="sales-right-stack">' +
      // Top 5 Seller Card
      '<section class="sb-card sb-top-seller">' +
      '<div class="sb-card-head">' +
      '<div>' +
      '<h3>Top 5 Seller</h3>' +
      '<span>' + esc(skuSubLab) + '</span>' +
      '</div>' +
      '<div class="sb-sku-metric-toggle">' +
      '<button type="button" class="' + (STATE.skuMetric === 'qty' ? 'on' : '') + '" data-sku-metric="qty">Qty</button>' +
      '<button type="button" class="' + (STATE.skuMetric === 'rev' ? 'on' : '') + '" data-sku-metric="rev">Omzet</button>' +
      '</div>' +
      '</div>' +
      renderSkuList(top5, false, totalSkuQty, totalSkuRev) +
      '</section>' +
      // 5 Worst Performer Card
      '<section class="sb-card sb-worst-seller">' +
      '<div class="sb-card-head">' +
      '<div>' +
      '<h3>5 Worst Performer (Slow Moving)</h3>' +
      '<span>' + esc(skuSubLab) + '</span>' +
      '</div>' +
      '</div>' +
      renderSkuList(worst5, true, totalSkuQty, totalSkuRev) +
      '</section>' +
      '</div>' +
      '</div>';

    html += '</div>' + renderFormatHelpModal() + renderReportSourceChoiceModal() + renderReportPreviewModal() + renderImportStatusModal();
    board.innerHTML = html;
    if (board.setAttribute) board.setAttribute('data-ready', '1');
    STATE.draw = false;
    bind();
  }

  function bind() {
    var host = document.getElementById('sales'); if (!host) return;

    // Mode switches
    host.querySelectorAll('[data-mode]').forEach(function (b) {
      b.onclick = function () {
        STATE.mode = b.getAttribute('data-mode');
        applyModeWindow();
        draw();
      };
    });

    // SKU Metric toggle (Qty vs Omzet)
    host.querySelectorAll('[data-sku-metric]').forEach(function (b) {
      b.onclick = function () {
        STATE.skuMetric = b.getAttribute('data-sku-metric');
        draw();
      };
    });

    // Reset slice button
    var resetBtn = host.querySelector('#sbResetSlice');
    if (resetBtn) {
      resetBtn.onclick = function () {
        STATE.slice = null;
        draw();
      };
    }

    // Chart slice triggers (dots on daily, bars on weekly/monthly)
    host.querySelectorAll('[data-slice-type]').forEach(function (el) {
      el.onclick = function () {
        var t = el.getAttribute('data-slice-type');
        var id = el.getAttribute('data-slice-id');
        var lab = el.getAttribute('data-slice-label');
        if (STATE.slice && STATE.slice.type === t && STATE.slice.id === id) {
          STATE.slice = null; // toggle off if already selected
        } else {
          STATE.slice = { type: t, id: id, label: lab };
        }
        draw();
      };
    });

    var statusClose = host.querySelector('#sbImportStatusClose'); if(statusClose) statusClose.onclick=function(){STATE.importStatus=null;draw();};
    var statusOverlay=host.querySelector('#sbImportStatusOverlay'); if(statusOverlay) statusOverlay.onclick=function(e){if(e.target===statusOverlay && STATE.importStatus.type!=='progress'){STATE.importStatus=null;draw();}};
    // Format Help Modal
    var btnFormat = host.querySelector('#sbBtnFormat');
    if (btnFormat) btnFormat.onclick = function () { STATE.showHelp = true; draw(); };
    var modalClose = host.querySelector('#sbModalClose');
    if (modalClose) modalClose.onclick = function () { STATE.showHelp = false; draw(); };
    var modalOk = host.querySelector('#sbModalOk');
    if (modalOk) modalOk.onclick = function () { STATE.showHelp = false; draw(); };
    var modalOverlay = host.querySelector('#sbModalOverlay');
    if (modalOverlay) {
      modalOverlay.onclick = function (e) {
        if (e.target === modalOverlay) { STATE.showHelp = false; draw(); }
      };
    }

    // Two-source selection is evaluated from live authenticated Owner context.
    var fileInput = host.querySelector('#sbFileInput');
    var btnChoose = host.querySelector('#sbBtnChoose') || host.querySelector('#sbBtnChooseEmpty');
    var reportFlag = window.__HASNARIA_ENABLE_PRODUCT_REPORT_V1 === true;
    if (btnChoose && fileInput) {
      btnChoose.onclick = function () {
        if(reportFlag){STATE.reportChoiceOpen=true;draw();}
        else fileInput.click();
      };
    }
    var reportChoiceClose=host.querySelector('#sbReportChoiceClose');
    if(reportChoiceClose)reportChoiceClose.onclick=function(){STATE.reportChoiceOpen=false;draw();};
    var reportChoiceOverlay=host.querySelector('#sbReportChoiceOverlay');
    if(reportChoiceOverlay)reportChoiceOverlay.onclick=function(e){
      if(e.target===reportChoiceOverlay){STATE.reportChoiceOpen=false;draw();}
    };
    host.querySelectorAll('[data-hsn-report-type]').forEach(function(button){
      button.onclick=function(){
        if(!reportFlag||!fileInput)return;
        var kind=button.getAttribute('data-hsn-report-type');
        if(kind!=='detail'&&kind!=='product')return;
        STATE.selectedUploadType=kind;STATE.reportPreview=null;STATE.stagedFiles=[];
        STATE.showReportPreview=false;STATE.reportReconciliation=null;STATE.reportReconcileError='';
        STATE.reportSaveResult=null;STATE.reportSaveError='';STATE.reportSaving=false;
        fileInput.value='';
        fileInput.accept=kind==='product'?'.xlsx,.xls':'.csv,.xlsx,.xls,.txt';
        fileInput.multiple=(kind==='detail');
        // Keep the input alive until onchange; do not redraw here.
        fileInput.click();
      };
    });
    var reportPreviewClose=host.querySelector('#sbReportPreviewClose');
    var reportPreviewOkay=host.querySelector('#sbReportPreviewOkay');
    if(reportPreviewClose)reportPreviewClose.onclick=function(){STATE.showReportPreview=false;draw();};
    if(reportPreviewOkay)reportPreviewOkay.onclick=function(){STATE.showReportPreview=false;draw();};
    var reportPreviewOverlay=host.querySelector('#sbReportPreviewOverlay');
    if(reportPreviewOverlay)reportPreviewOverlay.onclick=function(e){
      if(e.target===reportPreviewOverlay){STATE.showReportPreview=false;draw();}
    };
    var reportStageButton=host.querySelector('#sbReportStageConfirm');
    if(reportStageButton){
      reportStageButton.onclick=async function(){
        if(!reportFlag || STATE.reportSaving || STATE.reportSaveResult)return;
        if(!STATE.reportPreview || !STATE.stagedFiles || STATE.stagedFiles.length!==1)
          { STATE.reportSaveError='Preview satu file Excel harus valid sebelum menyimpan.';draw();return; }
        var service=window.__HASNARIA_PRODUCT_REPORT_V1;
        if(!service || !(service.isSingaporeUat(SB)||service.isTokyoProduction(SB)))
          { STATE.reportSaveError='Target database upload SKU tidak valid.';draw();return; }
        var targetProd=service.isTokyoProduction(SB);
        var destination=targetProd?'Tokyo Production (REVIEW ONLY)':'Singapore TEST';
        if(!window.confirm('Simpan Rekap Produk '+STATE.reportPreview.period_month+
           ' ke '+destination+' sebagai UNDER_REVIEW? Ini bukan penjualan baru; tidak akan mengubah KPI, BOM aktif, atau stok.'))
          return;
        STATE.reportSaving=true;STATE.reportSaveError='';
        draw();
        try {
          var token=await getTok();
          if(!token)throw new Error('Sesi Owner tidak tersedia. Silakan login ulang.');
          var outlet=targetProd
            ? await service.resolveProductionOutlet(BRAND,token,KEY)
            : await service.resolveSingaporeOutlet(BRAND,token,KEY);
          var result=await service.stagePreview(
            STATE.stagedFiles[0],await getFileMatrix(STATE.stagedFiles[0]),{
              singaporeUatApproved:!targetProd,
              tokyoReviewApproved:targetProd,reviewOnly:targetProd,
              enableWrite:true,confirmed:true,
              brandId:BRAND,outletId:outlet.id,supabaseUrl:SB,publishableKey:KEY,
              getAccessToken:async function(){return token;}
            });
          if(!result || !result.receipt || !result.receipt.batch_id)
            throw new Error('Tanda terima database tidak lengkap');
          STATE.reportSaveResult={
            status:result.receipt.status || result.status,
            batch_id:result.receipt.batch_id
          };
          STATE.msg=result.recovered_from_uncertain_post
            ? 'Koneksi sempat terputus, tetapi batch ditemukan di '+destination+'. Tidak ada unggah ulang.'
            : (result.status==='existing'
              ? 'Rekap SKU sudah tersimpan di '+destination+'. Tidak dibuat duplikat.'
              : 'Rekap SKU disimpan untuk review di '+destination+'; belum memengaruhi stok.');
        } catch(err){
          STATE.reportSaveError=err&&err.message?err.message:String(err);
        } finally {
          STATE.reportSaving=false;
          STATE.showReportPreview=true;draw();
        }
      };
    }

    var reconcileChooser=host.querySelector('#sbReportReconcileChoose');
    var reconcileInput=host.querySelector('#sbReportReconcileInput');
    if(reconcileChooser && reconcileInput){
      reconcileChooser.onclick=function(){reconcileInput.click();};
      reconcileInput.onchange=async function(){
        if(!reconcileInput.files||!reconcileInput.files.length)return;
        STATE.reportReconcileError='';STATE.reportReconciliation=null;
        try{
          if(!window.__HASNARIA_SALES_RECONCILE_V1 || !STATE.reportPreview)
            throw new Error('Pembaca rekonsiliasi belum tersedia');
          var detailFile=reconcileInput.files[0];
          var matrix=await getFileMatrix(detailFile);
          STATE.reportReconciliation=window.__HASNARIA_SALES_RECONCILE_V1.reconcile(matrix,STATE.reportPreview);
        }catch(ex){
          STATE.reportReconcileError=ex&&ex.message?ex.message:String(ex);
        }
        STATE.showReportPreview=true;draw();
      };
    }

    if (fileInput) {
      fileInput.onchange = async function () {
        if (fileInput.files && fileInput.files.length) {
          var flist = Array.prototype.slice.call(fileInput.files);
          STATE.stagedFiles = flist;
          STATE.error = '';
          STATE.msg = '';
          if(reportFlag && STATE.selectedUploadType==='product'){
            var productFile=flist[0],service=window.__HASNARIA_PRODUCT_REPORT_V1;
            STATE.reportChoiceOpen=false;STATE.showReportPreview=false;
            STATE.importStatus={type:'progress',message:'Membaca file rekap produk',detail:productFile.name,percent:8};
            draw();
            try{
              if(flist.length!==1)throw new Error('Rekap Produk harus satu file Excel per bulan.');
              if(!service)throw new Error('Pembaca rekap belum siap. Refresh halaman.');
              var matrix=await getFileMatrix(productFile);
              STATE.importStatus={type:'progress',message:'Memvalidasi data di backend',detail:'Memeriksa periode, SKU, kuantitas dan nilai penjualan…',percent:22};draw();
              var parsed=service.parseMatrix(matrix);
              var targetProd=service.isTokyoProduction(SB);
              STATE.importStatus={type:'progress',message:'Menyimpan rekap produk',detail:'Mengirim data ke database '+(targetProd?'Tokyo · review Owner':'Singapore · staging UAT')+'…',percent:38};draw();
              var token=await getTok();
              if(!token)throw new Error('Sesi Owner tidak tersedia. Silakan login ulang.');
              var outlet=targetProd
                ? await service.resolveProductionOutlet(BRAND,token,KEY)
                : await service.resolveSingaporeOutlet(BRAND,token,KEY);
              var result=await service.stagePreview(productFile,matrix,{
                singaporeUatApproved:!targetProd,tokyoReviewApproved:targetProd,reviewOnly:targetProd,
                enableWrite:true,confirmed:true,brandId:BRAND,outletId:outlet.id,
                supabaseUrl:SB,publishableKey:KEY,getAccessToken:async function(){return token;},
                onProgress:function(percent,message){
                  STATE.importStatus={type:'progress',message:message||'Mengunggah rekap produk',
                    detail:'Jangan tutup halaman selama proses berlangsung.',percent:Math.max(38,Math.min(94,percent))};
                  draw();
                }
              });
              if(!result||!result.receipt||!result.receipt.batch_id)throw new Error('Tanda terima database tidak lengkap');
              STATE.reportPreview=null;STATE.reportReconciliation=null;STATE.reportSaveError='';
              STATE.reportSaveResult={status:result.receipt.status||result.status,batch_id:result.receipt.batch_id};
              STATE.stagedFileType='Rekap SKU bulanan — tersimpan untuk review';
              STATE.stagedFileRows=parsed.source_row_count;
              STATE.importStatus={type:'success',message:'Rekap produk berhasil disimpan',
                detail:'Batch '+result.receipt.batch_id+' · '+parsed.period_month+' · '+parsed.source_row_count+' baris. Belum mengubah omzet resmi atau stok.'};
              STATE.msg='Rekap produk tersimpan untuk review Owner.';
            }catch(e){
              STATE.importStatus={type:'error',message:'Rekap produk belum berhasil disimpan',
                detail:(e&&e.message?e.message:String(e))+' File sumber tetap dipertahankan. Periksa status batch sebelum mencoba ulang.'};
            }finally{
              STATE.importProgress='';
              STATE.stagedFiles=[];
              STATE.selectedUploadType=null;
              if(fileInput)fileInput.value='';
            }
            draw();return;
          }
          STATE.reportChoiceOpen=false;
          if (flist.length === 1) {
            try {
              var rawPreview = await previewFileType(flist[0]);
              STATE.stagedFileType = rawPreview.label;
              STATE.stagedFileRows = rawPreview.count;
            } catch (e) {
              STATE.stagedFileType = 'File Majoo (' + flist[0].name.split('.').pop().toUpperCase() + ')';
            }
          } else {
            STATE.stagedFileType = flist.length + ' File Majoo';
            STATE.stagedFileRows = 0;
          }
          // Legacy Excel preview also passes through readFileMatrix() and may
          // leave the same 15% modal visible after the file type is detected.
          if(!STATE.importing && STATE.importStatus && STATE.importStatus.type==='progress'){
            STATE.importStatus=null;
            STATE.importProgress='';
          }
          draw();
        }
      };
    }

    var btnCancelFile = host.querySelector('#sbBtnCancelFile');
    if (btnCancelFile) {
      btnCancelFile.onclick = function () {
        STATE.stagedFiles = [];
        STATE.stagedFileType = '';
        STATE.reportPreview = null;
        STATE.reportReconciliation = null;
        STATE.reportReconcileError = '';
        STATE.reportSaveResult = null;
        STATE.reportSaveError = '';
        STATE.reportSaving = false;
        STATE.selectedUploadType = null;
        if (fileInput) fileInput.value = '';
        draw();
      };
    }

    // Submit button
    var btnSubmit = host.querySelector('#sbBtnSubmit');
    if (btnSubmit) {
      btnSubmit.onclick = function () {
        if (STATE.stagedFiles && STATE.stagedFiles.length && !STATE.importing) {
          if(reportFlag && STATE.selectedUploadType==='product'){
            if(STATE.reportPreview){STATE.showReportPreview=true;draw();}
            else {STATE.error='Preview rekap belum valid. Pilih ulang file.';draw();}
            return;
          }
          importFiles(STATE.stagedFiles);
        }
      };
    }

    // Demo Data Seeder (quick load of Jan 2026 data if empty)
    var btnSeedDemo = host.querySelector('#sbBtnSeedDemo');
    if (btnSeedDemo) {
      btnSeedDemo.onclick = function () {
        seedJanuary2026();
      };
    }

    // Single monthly period filter. Day/week buttons only change chart granularity inside the selected month.
    var monthEl = host.querySelector('#sbMonth');
    if (monthEl) {
      monthEl.onchange = function () {
        var ym = monthEl.value;
        if (!ym) return;
        STATE.viewMonth = ym;
        STATE.slice = null;
        STATE.viewFrom = ym + '-01';
        STATE.viewTo = lastDayOfMonth(ym);
        draw();
      };
    }
  }

  function addScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script'); s.src = src; s.onload = resolve; s.onerror = reject; document.head.appendChild(s);
    });
  }

  async function ensureXLSX() {
    if (window.XLSX) return;
    STATE.importStatus = {type:'progress',message:'Menyiapkan pembaca Excel',detail:'Memuat komponen XLSX…',percent:7};
    STATE.importProgress = 'Menyiapkan pembaca Excel…';
    draw();
    try {
      await Promise.race([
        addScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'),
        new Promise(function (_, reject) { setTimeout(function () { reject(new Error('Pembaca Excel terlalu lama dimuat. Periksa koneksi internet lalu coba lagi.')); }, 20000); })
      ]);
    } catch (e) {
      throw new Error('Gagal memuat pembaca Excel. ' + (e && e.message ? e.message : 'Silakan coba lagi.'));
    }
    if (!window.XLSX) throw new Error('Pembaca Excel belum siap.');
  }

  function parseTextLines(text) {
    var lines = String(text || '').split(/\r?\n/).filter(function (x) { return x.trim(); });
    if (!lines.length) return [];
    var sample = lines.slice(0, 10).join('\n');
    var delim = (sample.match(/;/g) || []).length >= (sample.match(/,/g) || []).length ? ';' : ',';
    if ((sample.match(/\t/g) || []).length > (sample.match(/;/g) || []).length) delim = '\t';
    function split(line) {
      var out = [], cur = '', q = false;
      for (var i = 0; i < line.length; i++) {
        var c = line[i];
        if (c === '"') {
          if (q && line[i + 1] === '"') { cur += '"'; i++; }
          else q = !q;
        } else if (c === delim && !q) {
          out.push(cur); cur = '';
        } else cur += c;
      }
      out.push(cur);
      return out;
    }
    return lines.map(split);
  }

  async function readFileMatrix(file, preciseNumbers) {
    var ext = file.name.toLowerCase().split('.').pop();
    if (ext === 'xlsx' || ext === 'xls') {
      await ensureXLSX();
      STATE.importStatus = {type:'progress',message:'Membaca file Excel',detail:file.name,percent:10};
      STATE.importProgress = 'Membaca isi Excel…';
      draw();
      var buf = await file.arrayBuffer();
      STATE.importStatus = {type:'progress',message:'Memproses file Excel',detail:file.name,percent:15};
      STATE.importProgress = 'Memproses sheet…';
      draw();
      // Monthly SKU reports carry sub-rupiah HPP precision. Using formatted
      // display text can round the real cell value and cause false mismatch
      // against immutable Supabase source lines. Keep the legacy Detail path
      // byte-for-byte equivalent to its previous raw:false behavior.
      var wb = XLSX.read(buf, { type: 'array', cellDates: !preciseNumbers, raw: true, dense: true, cellStyles: false, cellHTML: false, cellFormula: false });
      var sh = wb.Sheets[wb.SheetNames[0]];
      return XLSX.utils.sheet_to_json(sh, { header: 1, defval: '', raw: !!preciseNumbers });
    }
    return parseTextLines(await file.text());
  }

  function detectMajooType(matrix) {
    for (var i = 0; i < Math.min(25, matrix.length); i++) {
      var row = (matrix[i] || []).map(normHeader);
      // Format 1: Detail Transaksi
      if (row.some(function (c) { return c.includes('no transaksi'); }) && row.some(function (c) { return c.includes('produk') || c.includes('penjualan') || c.includes('waktu'); })) {
        return { type: 'transactions', headerRow: i, label: 'Detail Transaksi Majoo' };
      }
      // Format 2: Laporan Penjualan Produk
      if (row.some(function (c) { return c === 'produk'; }) && row.some(function (c) { return c === 'sku'; }) && row.some(function (c) { return c.includes('jumlah'); })) {
        return { type: 'products', headerRow: i, label: 'Laporan Penjualan Produk Majoo' };
      }
      // Format 3: Laporan Penjualan per Periode
      if (row.some(function (c) { return c.includes('periode'); }) && row.some(function (c) { return c.includes('penjualan'); }) && row.some(function (c) { return c.includes('transaksi') || c.includes('produk'); })) {
        return { type: 'daily_period', headerRow: i, label: 'Laporan Penjualan per Periode Majoo' };
      }
    }
    return { type: 'generic', headerRow: 0, label: 'File Majoo Standard' };
  }

  // Cache separately by File object and precision mode: legacy Detail imports
  // must never reuse the SKU report raw-number matrix (or vice versa).
  var fileMatrixCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  async function getFileMatrix(file) {
    var ext = String(file && file.name || '').toLowerCase().split('.').pop();
    var preciseNumbers = window.__HASNARIA_ENABLE_PRODUCT_REPORT_V1 === true &&
      STATE.selectedUploadType === 'product' && (ext === 'xlsx' || ext === 'xls');
    var mode = preciseNumbers ? 'sku_precision' : 'legacy_display';
    var cached = fileMatrixCache && fileMatrixCache.get(file);
    if (cached && cached[mode]) return cached[mode];
    var matrix = await readFileMatrix(file, preciseNumbers);
    if (fileMatrixCache) {
      if (!cached) cached = {};
      cached[mode] = matrix;
      fileMatrixCache.set(file, cached);
    }
    return matrix;
  }

  async function previewFileType(file) {
    var matrix = await getFileMatrix(file);
    var det = detectMajooType(matrix);
    return { label: det.label, count: matrix.length - det.headerRow - 1 };
  }

  function normalizeImport(matrix) {
    if (!matrix || !matrix.length) throw new Error('File kosong atau tidak terbaca.');
    var det = detectMajooType(matrix);
    var hi = det.headerRow;
    var heads = (matrix[hi] || []).map(function (x, i) { var h = String(x == null ? '' : x).trim(); return h || ('col' + i); });
    var rows = [];

    for (var r = hi + 1; r < matrix.length; r++) {
      var vals = matrix[r] || [];
      var joined = vals.map(function (x) { return String(x == null ? '' : x).trim(); }).join(' ').toLowerCase();
      if (!joined || joined.indexOf('powered by') >= 0) continue;
      var o = {};
      heads.forEach(function (h, idx) { o[h] = vals[idx] == null ? '' : vals[idx]; });
      rows.push(o);
    }
    if (!rows.length) throw new Error('Tidak ada baris data setelah header ' + det.label);

    var keys = Object.keys(rows[0]);

    // TYPE 1: DETAIL TRANSAKSI
    if (det.type === 'transactions') {
      var kDate = findKey(keys, [/waktu order/, /waktu bayar/, /tanggal/, /date/, /periode/]);
      var kTotal = findKey(keys, [/total penjualan/, /penjualan bersih/, /penjualan rp/, /omzet/, /omset/, /^penjualan$/]);
      var kProd = findKey(keys, [/^produk$/, /nama produk/, /item/, /sku/]);
      var kPay = findKey(keys, [/metode pembayaran/, /metode bayar/, /pembayaran/, /payment/]);
      var kTrx = findKey(keys, [/no transaksi/, /order id/, /struk/]);

      var groups = {};
      rows.forEach(function (row, idx) {
        var d = parseDate(kDate ? row[kDate] : null);
        if (!d) return;
        var g = groups[d] || (groups[d] = { date: d, omzet: 0, trxSet: new Set(), cash: 0, qris: 0, tf: 0, skus: {} });
        var tot = revenue(kTotal ? row[kTotal] : null) || 0;
        g.omzet += tot;
        var tid = (kTrx && row[kTrx] ? String(row[kTrx]).trim() : '') || ('r' + idx);
        g.trxSet.add(tid);

        var pay = (kPay && row[kPay] ? String(row[kPay]).toLowerCase() : '');
        if (pay.includes('cash') || pay.includes('tunai')) g.cash += tot;
        else if (pay.includes('qris')) g.qris += tot;
        else g.tf += tot;

        var prodStr = kProd ? String(row[kProd] || '') : '';
        if (prodStr) {
          prodStr.split(',').forEach(function (p) {
            var pName = p.trim();
            if (pName) g.skus[pName] = (g.skus[pName] || 0) + 1;
          });
        }
      });

      return Object.keys(groups).sort().map(function (d) {
        var g = groups[d];
        return {
          date: d,
          omzet: Math.round(g.omzet),
          trx: g.trxSet.size,
          cash: Math.round(g.cash),
          qris: Math.round(g.qris),
          tf: Math.round(g.tf),
          skus: Object.keys(g.skus).map(function (k) {
            var qty = g.skus[k];
            var up = PRICE_MAP[k.toUpperCase()] || 0;
            return { name: k, qty: qty, rev: qty * up };
          }).sort(function (a, b) { return b.qty - a.qty; })
        };
      });
    }

    // TYPE 2: LAPORAN PENJUALAN PRODUK
    if (det.type === 'products') {
      var kProdName = findKey(keys, [/^produk$/, /nama produk/, /item/]);
      var kQty = findKey(keys, [/jumlah terjual/, /qty/, /quantity/, /terjual/]);
      var kRev = findKey(keys, [/penjualan rp/, /penjualan/, /total penjualan/, /omzet/]);

      // Extract date range from top metadata lines
      var rangeStart = '', rangeEnd = '';
      for (var mi = 0; mi < hi; mi++) {
        var metaLine = (matrix[mi] || []).join(' ');
        var mRange = metaLine.match(/(\d{1,2}\s+[A-Za-z]+\s+\d{4})\s*[-–]\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})/);
        if (mRange) {
          rangeStart = parseDate(mRange[1]); rangeEnd = parseDate(mRange[2]);
          break;
        }
      }
      if (!rangeStart) rangeStart = new Date().toISOString().slice(0, 10);
      if (!rangeEnd) rangeEnd = rangeStart;

      var parsedSkus = [];
      rows.forEach(function (row) {
        var p = kProdName ? String(row[kProdName] || '').trim() : '';
        var q = num(kQty ? row[kQty] : null);
        var r = num(kRev ? row[kRev] : null) || 0;
        if (p && q != null && q > 0) {
          parsedSkus.push({ name: p, qty: Math.round(q), rev: Math.round(r) });
        }
      });

      // Distribute SKU proportionally onto the dates of this range
      var outList = [];
      var curDate = rangeStart;
      while (curDate <= rangeEnd) {
        outList.push({ date: curDate, omzet: 0, trx: 0, cash: 0, qris: 0, tf: 0, skus: [] });
        curDate = addDays(curDate, 1);
      }
      // Put the products on the month
      if (outList.length === 1) {
        outList[0].skus = parsedSkus;

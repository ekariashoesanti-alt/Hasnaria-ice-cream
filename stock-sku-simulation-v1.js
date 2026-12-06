/* HASNARIA — monthly SKU -> BOM source-only simulation.
 * Any output is a theoretical raw recipe requirement, NEVER a warehouse debit.
 * Financial and stock posting must be independently authorized.
 */
(function(root){
  'use strict';
  function text(x){return String(x==null?'':x).normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();}
  // Explicitly owner-approved POS variants that roll up to existing master products.
  // Keep source SKU intact; never overwrite products.sku or create duplicate stock recipes.
  var PRODUCT_ALIASES={
    'rabokki rose':'rabokki',
    'topokki rose':'topokki'
  };
  function validCount(x){return Number.isSafeInteger(Number(x))&&Number(x)>=0;}
  function calc(input){
    var o=input||{},b=o.batch||{},lines=o.lines||[],products=o.products||[],
      components=o.components||[],items=o.items||[],approvals=o.approvals||[],
      conversions=o.conversions||[];
    if(!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(String(b.period_month||'').slice(0,10)))
      throw Error('Periode batch SKU tidak valid');
    if(b.status!=='under_review'&&b.status!=='approved')
      throw Error('Status batch SKU tidak cocok untuk simulasi read-only');
    if(!Array.isArray(lines)||!lines.length||lines.length>500)
      throw Error('Baris SKU tidak lengkap');
    if(Number(b.source_row_count)!==lines.length)
      throw Error('Jumlah baris SKU berbeda dari tanda terima batch');
    var index=new Map(),skuIndex=new Map(),inventory=new Map(),approval=new Map(),componentMap=new Map(),
      convertMap=new Map(),seenSku=new Set(),ingredients=new Map(),productResults=[],unresolved=[];
    products.forEach(function(p){
      if(!p||!p.id)return;
      if(text(p.name)){
        var key=text(p.name),group=index.get(key)||[];
        group.push(p);index.set(key,group);
      }
      if(text(p.sku)){
        var skuKey=text(p.sku),skuGroup=skuIndex.get(skuKey)||[];
        skuGroup.push(p);skuIndex.set(skuKey,skuGroup);
      }
    });
    items.forEach(function(x){if(x&&x.id)inventory.set(x.id,x)});
    approvals.forEach(function(x){if(x&&x.product_id)approval.set(x.product_id,x)});
    components.forEach(function(c){
      if(!c||!c.product_id||c.active===false)return;
      var ar=componentMap.get(c.product_id)||[];ar.push(c);componentMap.set(c.product_id,ar);
    });
    conversions.forEach(function(c){
      if(!c||!c.product_id||!c.inventory_item_id)return;
      var k=c.product_id+'|'+c.inventory_item_id;
      var a=convertMap.get(k)||[];a.push(c);convertMap.set(k,a);
    });
    var totalUnits=0,skuWithBom=0,unitsWithBom=0,unsafeMapping=0,
      refundsExposure=0,qtySourceReady=0,missingBom=0,unitsNoBom=0;
    lines.forEach(function(line){
      var name=String(line.source_product_name||'').trim(),sku=String(line.source_sku||'').trim(),
        key=text(sku),qty=Number(line.quantity),refund=Number(line.refund_quantity||0);
      if(!sku||!name||seenSku.has(key))throw Error('SKU sumber kosong atau duplikat');
      seenSku.add(key);
      if(!validCount(qty)||!validCount(refund)||refund>qty)
        throw Error('Qty / refund SKU tidak valid');
      totalUnits+=qty; refundsExposure+=refund;
      var aliasTarget=PRODUCT_ALIASES[text(name)],aliasMatches=aliasTarget?(index.get(aliasTarget)||[]):[],
        skuMatches=skuIndex.get(key)||[],nameMatches=index.get(text(name))||[],
        matches=skuMatches.length?skuMatches:(nameMatches.length?nameMatches:aliasMatches),
        mappingMethod=skuMatches.length?'exact_sku':(nameMatches.length?'exact_name':(aliasMatches.length?'approved_alias':'unmatched')),
        p=matches.length===1?matches[0]:null,
        raw=p?componentMap.get(p.id)||[]:[],componentsValid=raw.length>0&&raw.every(function(c){
          return c.inventory_item_id&&Number(c.qty_per_sale)>0&&Number.isFinite(Number(c.qty_per_sale))&&inventory.has(c.inventory_item_id);
        });
      var reason=!p?(matches.length?'AMBIGUOUS_NAME':'UNMATCHED_NAME'):
        !p.active?'INACTIVE_PRODUCT':!raw.length?'NO_BOM':
        !componentsValid?'INVALID_BOM':'BOM_PRESENT_UNAPPROVED';
      if(!p||!p.active||!componentsValid){
        if(reason==='NO_BOM'){missingBom++;unitsNoBom+=qty;}
        unresolved.push({sku:sku,name:name,quantity:qty,reason:reason});
        if(!p||!p.active)unsafeMapping++;
      }else{
        skuWithBom++;unitsWithBom+=qty;
        var approved=approval.get(p.id);
        var fullyApproved=approved&&approved.status==='verified';
        // Group by inventory item + ORIGINAL unit, not price, SKU name or package size.
        raw.forEach(function(c){
          var item=inventory.get(c.inventory_item_id),unit=String(item.unit||'').trim(),
            amount=qty*Number(c.qty_per_sale),potentialRefund=refund*Number(c.qty_per_sale),
            k=item.id+'|'+unit,
            conversionsFor=convertMap.get(p.id+'|'+item.id)||[],
            conversionVerified=conversionsFor.length>0&&
              conversionsFor.every(function(x){return x.status==='verified'&&Number(x.units_per_purchase_unit)>0});
          if(!Number.isFinite(amount)||!Number.isFinite(potentialRefund)||amount<0)
            throw Error('Kebutuhan BOM melewati batas aman');
          var result=ingredients.get(k)||{inventory_item_id:item.id,item_name:String(item.item_name||''),
            unit:unit||'satuan belum diketahui',raw_requirement:0,possible_refund_raw:0,
            product_ids:new Set(),needs_review:false,non_approved_rows:0,conversion_coverage:false};
          result.raw_requirement+=amount;
          result.possible_refund_raw+=potentialRefund;
          result.product_ids.add(p.id);
          var needsReview=!fullyApproved||c.bom_status!=='verified'||!conversionVerified||!unit;
          result.needs_review=result.needs_review||needsReview;
          if(needsReview)result.non_approved_rows++;
          result.conversion_coverage=result.conversion_coverage||conversionVerified;
          ingredients.set(k,result);
        });
        if(fullyApproved&&raw.every(function(c){return c.bom_status==='verified'}))qtySourceReady++;
      }
      productResults.push({sku:sku,name:name,quantity:qty,refund_quantity:refund,
        product_id:p?p.id:null,mapping_method:p?mappingMethod:'unmatched',mapping_by_name_only:!!(p&&mappingMethod==='exact_name'),has_bom:!!(p&&p.active&&componentsValid),
        status:reason});
    });
    // Owner review queue: rank by REAL Majoo quantity, not sale-item name occurrences.
    // It is diagnostic only. Even an empty recipe warning list never permits posting.
    var reviewQueue=productResults.map(function(r){
      var reasons=[];
      if(!r.has_bom){ reasons.push(r.status); }
      else {
        var approvalRow=approval.get(r.product_id),recipe=componentMap.get(r.product_id)||[];
        if(!approvalRow||approvalRow.status!=='verified')reasons.push('RECIPE_NOT_APPROVED');
        if(recipe.some(function(c){return c.bom_status!=='verified'}))
          reasons.push('BOM_COMPONENT_UNVERIFIED');
        if(recipe.some(function(c){var item=inventory.get(c.inventory_item_id);
          return !item||!String(item.unit||'').trim();}))
          reasons.push('STOCK_UNIT_UNKNOWN');
        if(recipe.some(function(c){
          var arr=convertMap.get(r.product_id+'|'+c.inventory_item_id)||[];
          return !arr.length||!arr.every(function(x){
            return x.status==='verified'&&Number.isFinite(Number(x.units_per_purchase_unit))&&Number(x.units_per_purchase_unit)>0;
          });
        }))reasons.push('CONVERSION_UNVERIFIED');
      }
      return {sku:r.sku,name:r.name,quantity:r.quantity,has_bom:r.has_bom,
        recipe_review_reasons:reasons,requires_owner_review:reasons.length>0};
    }).sort(function(a,b){return b.quantity-a.quantity||text(a.name).localeCompare(text(b.name))});
    var summary=Array.from(ingredients.values()).map(function(x){return {
      inventory_item_id:x.inventory_item_id,item_name:x.item_name,unit:x.unit,
      raw_requirement:Number(x.raw_requirement.toFixed(6)),
      possible_refund_raw:Number(x.possible_refund_raw.toFixed(6)),
      contributing_products:x.product_ids.size,needs_review:x.needs_review,
      non_approved_rows:x.non_approved_rows,conversion_coverage:x.conversion_coverage
    }}).sort(function(a,b){return text(a.item_name).localeCompare(text(b.item_name))||text(a.unit).localeCompare(text(b.unit))});
    if(!Number.isSafeInteger(totalUnits))throw Error('Qty sumber melampaui batas aman');
    return {
      period_month:String(b.period_month).slice(0,10),source_status:b.status,
      source_batch_id:b.id||null,source_sha256:b.file_sha256||null,
      source_sku_count:lines.length,total_units:totalUnits,refunded_units:refundsExposure,
      unique_name_mapped:productResults.filter(function(x){return !!x.product_id;}).length,
      exact_sku_mapped:productResults.filter(function(x){return x.mapping_method==='exact_sku';}).length,
      exact_name_mapped:productResults.filter(function(x){return x.mapping_method==='exact_name';}).length,
      approved_alias_mapped:productResults.filter(function(x){return x.mapping_method==='approved_alias';}).length,
      unmapped_sku_count:productResults.filter(function(x){return !x.product_id;}).length,
      bom_sku_count:skuWithBom,bom_units:unitsWithBom,
      no_bom_sku_count:missingBom,no_bom_units:unitsNoBom,
      recipe_verified_sku_count:qtySourceReady,
      review_queue:reviewQueue,
      review_pending_sku_count:reviewQueue.filter(function(x){return x.requires_owner_review}).length,
      review_pending_units:reviewQueue.reduce(function(n,x){return n+(x.requires_owner_review?x.quantity:0)},0),
      ingredients:summary,unresolved:unresolved,products:productResults,
      report_not_final:b.status!=='approved',all_source_units_raw:true,
      can_modify_operational_stock:false,stock_posting_allowed:false,
      can_calculate_physical_warehouse_deduction:false
    };
  }
  var api={calculate:calc};
  if(root)root.__HASNARIA_STOCK_SKU_SIM_V1=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:null);

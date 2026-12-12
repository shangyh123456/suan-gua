/* 梅花易数 · 算卦 —— 浏览器版
 * 算法与 suangua.py（C 版 main.c）保持一致：
 *   时间起卦 / 数字起卦 / 卦运（十二辟卦 + 卦气值日）
 *   + 卦辞·大象·彖辞·爻辞·小象、体用五行、方位、卦气旺衰、日辰旬空月破
 */
(function (global) {
  'use strict';

  var D = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : (typeof SUANGUA_DATA !== 'undefined' ? SUANGUA_DATA : global.SUANGUA_DATA);
  var LUNAR_FIRST = 1901, LUNAR_LAST = 2100;

  /* ---------------- 公历 / 农历 ---------------- */
  function daysFromCivil(year, month, day) {
    var y = year - (month <= 2 ? 1 : 0);
    var era = Math.floor((y >= 0 ? y : y - 399) / 400);
    var yoe = y - era * 400;
    var doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
    var doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe - 719468;
  }

  function civilFromDays(z) {
    z += 719468;
    var era = Math.floor((z >= 0 ? z : z - 146096) / 146097);
    var doe = z - era * 146097;
    var yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
    var y = yoe + era * 400;
    var doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
    var mp = Math.floor((5 * doy + 2) / 153);
    var d = doy - Math.floor((153 * mp + 2) / 5) + 1;
    var m = mp < 10 ? mp + 3 : mp - 9;
    return [y + (m <= 2 ? 1 : 0), m, d];
  }

  function lunarLeapIndex(ly) { return D.LUNAR_INFO[ly - LUNAR_FIRST] & 0xF; }
  function lunarMonthDays(ly, pos) { return (D.LUNAR_INFO[ly - LUNAR_FIRST] >> (4 + pos - 1)) & 1 ? 30 : 29; }
  function lunarChunjieOffset(ly) { return (D.LUNAR_INFO[ly - LUNAR_FIRST] >> 17) & 0x3F; }

  function solarToLunar(sy, sm, sd) {
    var day = daysFromCivil(sy, sm, sd);
    var lunarYear = null, begin = 0;
    for (var y = LUNAR_FIRST; y <= LUNAR_LAST; y++) {
      begin = daysFromCivil(y, 1, 1) + lunarChunjieOffset(y);
      var nxt = (y < LUNAR_LAST)
        ? daysFromCivil(y + 1, 1, 1) + lunarChunjieOffset(y + 1)
        : daysFromCivil(2101, 1, 1);
      if (begin <= day && day < nxt) { lunarYear = y; break; }
    }
    if (lunarYear === null) return null;

    day -= begin;
    var leapIndex = lunarLeapIndex(lunarYear);
    for (var i = 1; i <= 13; i++) {
      if (leapIndex === 0 && i > 12) break;
      var length = lunarMonthDays(lunarYear, i);
      if (day < length) {
        var isLeap = leapIndex !== 0 && i === leapIndex;
        var month = (leapIndex !== 0 && i >= leapIndex) ? i - 1 : i;
        return [lunarYear, month, day + 1, isLeap];
      }
      day -= length;
    }
    return null;
  }

  /* ---------------- 基础换算 ---------------- */
  function shichenOf(hour) { return Math.floor((hour + 1) / 2) % 12 + 1; }

  function trigramsOf(no) {
    for (var s = 1; s <= 8; s++) {
      for (var x = 1; x <= 8; x++) {
        if (D.GUA64_INDEX[s - 1][x - 1] === no) return [s, x];
      }
    }
    return [1, 1];
  }
  function numToGua(n) { var m = ((n % 8) + 8) % 8; return m === 0 ? 8 : m; }

  function makeGua(shang, xia, dong) {
    var xb = 8 - xia, sb = 8 - shang;
    var y = [(xb >> 2) & 1, (xb >> 1) & 1, xb & 1, (sb >> 2) & 1, (sb >> 1) & 1, sb & 1];
    var xb2 = xb, sb2 = sb, yang;
    if (dong <= 3) { xb2 ^= 1 << (3 - dong); yang = (xb >> (3 - dong)) & 1; }
    else { sb2 ^= 1 << (3 - (dong - 3)); yang = (sb >> (3 - (dong - 3))) & 1; }
    var huXB = (y[1] << 2) | (y[2] << 1) | y[3];
    var huSB = (y[2] << 2) | (y[3] << 1) | y[4];
    return {
      shang: shang, xia: xia, dong: dong, yang: yang,
      bian_shang: 8 - sb2, bian_xia: 8 - xb2,
      hu_shang: 8 - huSB, hu_xia: 8 - huXB,
      ti: dong <= 3 ? shang : xia,
      yong: dong <= 3 ? xia : shang
    };
  }

  function seasonOf(lunarMonth) {
    if (lunarMonth === 1 || lunarMonth === 2) return 1;
    if (lunarMonth === 4 || lunarMonth === 5) return 3;
    if (lunarMonth === 7 || lunarMonth === 8) return 0;
    if (lunarMonth === 10 || lunarMonth === 11) return 2;
    return 4;
  }
  function seasonName(season) { return { 0: '秋', 1: '春', 2: '冬', 3: '夏' }[season] || '四季'; }

  /* ---------------- 五行 ---------------- */
  function wuXingOf(gua) { return D.WU_XING_INDEX[String(gua)]; }
  function wangShuai(element, season) {
    if (element === season) return 0;
    if (D.SHENG_NEXT[season] === element) return 1;
    if (D.SHENG_NEXT[element] === season) return 2;
    if (D.KE_NEXT[element] === season) return 3;
    return 4;
  }
  function relationOf(a, b) {
    if (a === b) return 0;
    if (D.SHENG_NEXT[a] === b) return 1;
    if (D.KE_NEXT[a] === b) return 2;
    if (D.SHENG_NEXT[b] === a) return 3;
    return 4;
  }
  function relPhrase(e, t) {
    if (e === t) return '比和（同为' + D.WU_XING_NAME[e] + '）';
    if (D.SHENG_NEXT[e] === t) return '生体（' + D.WU_XING_NAME[e] + '生' + D.WU_XING_NAME[t] + '）';
    if (D.KE_NEXT[e] === t) return '克体（' + D.WU_XING_NAME[e] + '克' + D.WU_XING_NAME[t] + '）';
    if (D.SHENG_NEXT[t] === e) return '泄体（' + D.WU_XING_NAME[t] + '生' + D.WU_XING_NAME[e] + '）';
    return '受制（' + D.WU_XING_NAME[t] + '克' + D.WU_XING_NAME[e] + '）';
  }
  function judgeTiYong(ti, yong, tiLevel) {
    var t = wuXingOf(ti), y = wuXingOf(yong);
    var tn = D.WU_XING_NAME[t], yn = D.WU_XING_NAME[y];
    var text, cat;
    if (t === y) { text = '体用比和（同为' + tn + '）—— 吉，同气相求，事顺'; cat = 0; }
    else if (D.SHENG_NEXT[y] === t) { text = '用生体（' + yn + '生' + tn + '）—— 吉，得外力之助'; cat = 0; }
    else if (D.SHENG_NEXT[t] === y) { text = '体生用（' + tn + '生' + yn + '）—— 耗，我生他，付出多、事缓'; cat = 1; }
    else if (D.KE_NEXT[y] === t) { text = '用克体（' + yn + '克' + tn + '）—— 凶，受制于人，阻力大'; cat = 2; }
    else { text = '体克用（' + tn + '克' + yn + '）—— 小吉，我能制之，然费心力'; cat = 3; }

    if (tiLevel === 0 || tiLevel === 1) {
      text += cat === 1 ? '；体气旺，耗可承受' : (cat === 2 ? '；体气旺，尚能支撑' : '；体气旺，更顺');
    } else if (tiLevel === 3 || tiLevel === 4) {
      text += cat === 0 ? '；然体气弱，力薄'
        : (cat === 1 ? '；体气弱，耗损尤甚'
          : (cat === 2 ? '；体气弱，雪上加霜' : '；体气弱，力不足'));
    }
    return text;
  }

  function mutualText(g) {
    var te = wuXingOf(g.ti);
    var ru = relationOf(wuXingOf(g.hu_shang), te);
    var rd = relationOf(wuXingOf(g.hu_xia), te);
    var score = 0;
    [ru, rd].forEach(function (r) {
      if (r === 0 || r === 1) score += 2; else if (r === 2) score -= 2; else if (r === 3) score -= 1;
    });
    var verdict = score >= 2 ? '过程较顺' : (score <= -2 ? '过程多阻' : '过程平缓');
    return '上' + D.BA_GUA[g.hu_shang] + '（' + D.WU_XING[g.hu_shang] + '）' + relPhrase(wuXingOf(g.hu_shang), te)
      + '，下' + D.BA_GUA[g.hu_xia] + '（' + D.WU_XING[g.hu_xia] + '）' + relPhrase(wuXingOf(g.hu_xia), te)
      + ' —— ' + verdict;
  }

  function bianText(g) {
    var bianYong = g.dong <= 3 ? g.bian_xia : g.bian_shang;
    var te = wuXingOf(g.ti), be = wuXingOf(bianYong);
    var r = relationOf(be, te);
    var verdict = { 0: '结局平顺', 1: '结局有益，事终得助', 2: '结局受制，防有反复', 3: '结局耗损，收尾费力' }[r] || '结局可控，劳而有成';
    return '变用卦' + D.BA_GUA[bianYong] + '（' + D.WU_XING[bianYong] + '）' + relPhrase(be, te) + ' —— ' + verdict;
  }

  /* ---------------- 日辰 / 月建 / 旬空 ---------------- */
  function dayIndex(y, m, d) {
    var jdn = daysFromCivil(y, m, d) + 2440588;
    return (jdn + 49) % 60;
  }
  function sinDeg(x) { return Math.sin(x * Math.PI / 180); }
  function sunApparentLongitude(jd) {
    var t = (jd - 2451545.0) / 36525.0;
    var l0 = 280.46646 + 36000.76983 * t + 0.0003032 * t * t;
    var m = 357.52911 + 35999.05029 * t - 0.0001537 * t * t;
    var c = (1.914602 - 0.004817 * t - 0.000014 * t * t) * sinDeg(m)
      + (0.019993 - 0.000101 * t) * sinDeg(2 * m)
      + 0.000289 * sinDeg(3 * m);
    var omega = 125.04 - 1934.136 * t;
    var lam = l0 + c - 0.00569 - 0.00478 * sinDeg(omega);
    lam = lam % 360;
    return lam < 0 ? lam + 360 : lam;
  }
  function winterSolsticeJD(year) {
    var lo = daysFromCivil(year, 12, 15) + 2440588.0 - 0.5;
    var hi = daysFromCivil(year, 12, 26) + 2440588.0 - 0.5;
    for (var i = 0; i < 60; i++) {
      var mid = (lo + hi) / 2.0;
      if (sunApparentLongitude(mid) > 270.0) hi = mid; else lo = mid;
    }
    return (lo + hi) / 2.0;
  }
  function chinaDateOfJD(jdUt, out) {
    var jdLocal = jdUt + 8.0 / 24.0;
    var jdn = Math.floor(jdLocal + 0.5);
    return civilFromDays(jdn - 2440588);
  }
  function winterSolsticeDate(year) { return chinaDateOfJD(winterSolsticeJD(year)); }

  function monthZhiOf(y, m, d) {
    var jd = daysFromCivil(y, m, d) + 2440588.0 - 0.5 + 4.0 / 24.0;
    var lam = sunApparentLongitude(jd);
    var idx = Math.floor(((lam - 315.0 + 360.0) % 360.0) / 30.0);
    return (2 + idx) % 12;
  }
  function buildShiling(y, m, d, lunarMonth) {
    var idx = dayIndex(y, m, d);
    var xunHead = idx - idx % 10;
    var monthZhi = monthZhiOf(y, m, d);
    return {
      lunar_month: lunarMonth,
      season: seasonOf(lunarMonth),
      day_gan: idx % 10,
      day_zhi: idx % 12,
      kong1: (xunHead + 10) % 12,
      kong2: (xunHead + 11) % 12,
      month_zhi: monthZhi,
      po_zhi: (monthZhi + 6) % 12
    };
  }
  function basePower(level) { return level <= 1 ? 2 : (level === 2 ? 1 : 0); }

  function naJiaText(g, sl) {
    var tiNa, yongNa;
    if (g.dong <= 3) { tiNa = D.NAJIA[g.shang].slice(3); yongNa = D.NAJIA[g.xia].slice(0, 3); }
    else { tiNa = D.NAJIA[g.xia].slice(0, 3); yongNa = D.NAJIA[g.shang].slice(3); }
    function marks(na) {
      var out = [];
      na.forEach(function (z) {
        var kong = z === sl.kong1 || z === sl.kong2;
        var po = z === sl.po_zhi;
        if (kong && po) out.push(D.DI_ZHI[z] + '空破');
        else if (kong) out.push(D.DI_ZHI[z] + '空');
        else if (po) out.push(D.DI_ZHI[z] + '破');
      });
      return out.length ? out.join(' ') : '无空破';
    }
    return '体' + D.BA_GUA[g.ti] + '支 ' + D.DI_ZHI[tiNa[0]] + '·' + D.DI_ZHI[tiNa[1]] + '·' + D.DI_ZHI[tiNa[2]] + '（' + marks(tiNa) + '）'
      + '；用' + D.BA_GUA[g.yong] + '支 ' + D.DI_ZHI[yongNa[0]] + '·' + D.DI_ZHI[yongNa[1]] + '·' + D.DI_ZHI[yongNa[2]] + '（' + marks(yongNa) + '）';
  }

  function guaQiIndex(y, m, d) {
    var day = daysFromCivil(y, m, d);
    var wd = winterSolsticeDate(y);
    var wday = daysFromCivil(wd[0], wd[1], wd[2]);
    if (day < wday) { wd = winterSolsticeDate(y - 1); wday = daysFromCivil(wd[0], wd[1], wd[2]); }
    return Math.floor((day - wday) / 6.0875) % 60;
  }

  /* ---------------- 起卦 ---------------- */
  function castTime(dt, extra) {
    var sy = dt.getFullYear(), sm = dt.getMonth() + 1, sd = dt.getDate(), hour = dt.getHours();
    var switched = false;
    if (hour >= 23) {
      var nx = new Date(dt.getTime() + 86400000);
      sy = nx.getFullYear(); sm = nx.getMonth() + 1; sd = nx.getDate();
      switched = true;
    }
    var lunar = solarToLunar(sy, sm, sd);
    if (!lunar) return null;
    var ly = lunar[0], lm = lunar[1], ld = lunar[2], isLeap = lunar[3];
    var nianZhi = (ly - 4) % 12 + 1;
    var shi = shichenOf(hour);
    var sumYmd = nianZhi + lm + ld;
    var total = sumYmd + shi;
    var shang = (sumYmd + (extra || 0)) % 8 || 8;
    var xia = total % 8 || 8;
    var dong = total % 6 || 6;
    var g = makeGua(shang, xia, dong);
    g.mode = extra ? 'shu' : 'time';
    g.shu = extra || 0;
    g.dt = dt;
    g.switched = switched;
    g.lunar_year = ly; g.lunar_month = lm; g.lunar_day = ld; g.is_leap = isLeap;
    g.nian_zhi = nianZhi; g.shi = shi;
    Object.assign(g, buildShiling(sy, sm, sd, lm));
    return g;
  }

  function castShu(n, dt) {
    return castTime(dt, n);
  }
  function castNumbers(n1, n2, now) {
    now = now || new Date();
    var shang = numToGua(n1), xia = numToGua(n2);
    var dong = (n1 + n2) % 6;
    if (dong === 0) dong = 6;
    var lunar = solarToLunar(now.getFullYear(), now.getMonth() + 1, now.getDate());
    var lm = lunar ? lunar[1] : 10;
    var g = makeGua(shang, xia, dong);
    g.mode = 'num'; g.n1 = n1; g.n2 = n2; g.lunar_month = lm;
    Object.assign(g, buildShiling(now.getFullYear(), now.getMonth() + 1, now.getDate(), lm));
    return g;
  }

  function castYun(dt) {
    var sy = dt.getFullYear(), sm = dt.getMonth() + 1, sd = dt.getDate(), hour = dt.getHours();
    var switched = false;
    if (hour >= 23) {
      var nx = new Date(dt.getTime() + 86400000);
      sy = nx.getFullYear(); sm = nx.getMonth() + 1; sd = nx.getDate();
      switched = true;
    }
    var lunar = solarToLunar(sy, sm, sd);
    if (!lunar) return null;
    var g = {
      mode: 'yun', dt: dt, switched: switched,
      lunar_year: lunar[0], lunar_month: lunar[1], lunar_day: lunar[2], is_leap: lunar[3]
    };
    Object.assign(g, buildShiling(sy, sm, sd, lunar[1]));
    return g;
  }

  /* ---------------- 文本输出（与 Python 版逐字对齐，供自检） ---------------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dispWidth(s) {
    var w = 0;
    for (var i = 0; i < s.length; i++) w += s.charCodeAt(i) > 0x7F ? 2 : 1;
    return w;
  }
  function pad(s, width) { return s + ' '.repeat(Math.max(0, width - dispWidth(s))); }

  function elementRows(g) {
    var te = wuXingOf(g.ti);
    var bianYong = g.dong <= 3 ? g.bian_xia : g.bian_shang;
    var rows = [['体卦', D.BA_GUA[g.ti], D.WU_XING[g.ti], '——', '本卦之主']];
    var r = relationOf(wuXingOf(g.yong), te);
    rows.push(['用卦', D.BA_GUA[g.yong], D.WU_XING[g.yong], relPhrase(wuXingOf(g.yong), te),
      { 0: '吉', 1: '吉', 2: '凶', 3: '耗' }[r] || '小吉']);
    [['上互', g.hu_shang], ['下互', g.hu_xia]].forEach(function (pair) {
      var label = pair[0], gu = pair[1];
      var rr = relationOf(wuXingOf(gu), te);
      rows.push([label, D.BA_GUA[gu], D.WU_XING[gu], relPhrase(wuXingOf(gu), te),
        { 0: '助', 1: '助', 2: '阻', 3: '泄' }[rr] || '制']);
    });
    r = relationOf(wuXingOf(bianYong), te);
    rows.push(['变用', D.BA_GUA[bianYong], D.WU_XING[bianYong], relPhrase(wuXingOf(bianYong), te),
      { 0: '结局平顺', 1: '结局有益', 2: '结局受制', 3: '结局耗损' }[r] || '结局可控']);
    return rows;
  }

  function renderText(g) {
    var out = [];
    if (g.mode === 'yun') return renderYunText(g);

    var title = g.mode === 'time' ? '时间起卦' : (g.mode === 'shu' ? '报数起卦' : '数字起卦');
    out.push('================ 梅花易数 · ' + title + ' ================');
    if (g.mode === 'time' || g.mode === 'shu') {
      var dt = g.dt;
      out.push('公历：' + dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()) + ' '
        + pad2(dt.getHours()) + ':' + pad2(dt.getMinutes()) + ':' + pad2(dt.getSeconds()));
      out.push('农历：' + D.TIAN_GAN[(g.lunar_year - 4) % 10] + D.DI_ZHI[(g.lunar_year - 4) % 12] + '年 '
        + (g.is_leap ? '闰' : '') + D.YUE_MING[g.lunar_month - 1] + D.RI_MING[g.lunar_day - 1] + ' '
        + D.DI_ZHI[g.shi - 1] + '时' + (g.switched ? '（子时换日）' : ''));
      out.push('起卦数：年 ' + g.nian_zhi + '，月 ' + g.lunar_month + '，日 ' + g.lunar_day + '，时 ' + g.shi + (g.shu ? '，报数 ' + g.shu : ''));
    } else {
      out.push('起卦数：第一数 ' + g.n1 + '，第二数 ' + g.n2);
    }

    var idx = D.GUA64_INDEX[g.shang - 1][g.xia - 1];
    var hu = D.GUA64_INDEX[g.hu_shang - 1][g.hu_xia - 1];
    var bian = D.GUA64_INDEX[g.bian_shang - 1][g.bian_xia - 1];
    var yao = D.YAO_MING[g.dong - 1][g.yang];
    var tiElem = wuXingOf(g.ti), yongElem = wuXingOf(g.yong);
    var tiLevel = wangShuai(tiElem, g.season), yongLevel = wangShuai(yongElem, g.season);
    var dayElem = D.ZHI_ELEMENT[g.day_zhi];
    var dayRel = relationOf(dayElem, tiElem);
    var adj = (dayRel === 0 || dayRel === 1) ? 1 : ((dayRel === 2 || dayRel === 3) ? -1 : 0);
    var power = Math.max(0, Math.min(2, basePower(tiLevel) + adj));

    out.push('上卦：' + D.BA_GUA[g.shang] + '（' + g.shang + '）  下卦：' + D.BA_GUA[g.xia] + '（' + g.xia + '）  动爻：' + yao);
    out.push('');
    out.push('本卦：' + D.GUA64_NAME[idx - 1]);
    out.push('卦辞：' + D.GUA_CI[idx - 1]);
    out.push('大象：' + D.GUA_XIANG[idx - 1]);
    out.push('彖辞：' + D.GUA_TUAN[idx - 1]);
    out.push('');
    out.push('互卦：' + D.GUA64_NAME[hu - 1]);
    out.push('互卦过程：' + mutualText(g));
    out.push('');
    out.push('变卦：' + D.GUA64_NAME[bian - 1]);
    out.push('变卦卦辞：' + D.GUA_CI[bian - 1]);
    out.push('变卦与体：' + bianText(g));
    out.push('');
    out.push('体卦：' + D.BA_GUA[g.ti] + '（' + D.WU_XING[g.ti] + '）  用卦：' + D.BA_GUA[g.yong] + '（' + D.WU_XING[g.yong] + '）');
    out.push('卦气：农历' + D.YUE_MING[g.lunar_month - 1] + '·' + seasonName(g.season) + '（' + D.WU_XING_NAME[g.season] + '旺）→ 月令：体'
      + D.WANG_SHUAI_NAME[tiLevel] + '（' + D.WANG_SHUAI_POWER[tiLevel] + '），用'
      + D.WANG_SHUAI_NAME[yongLevel] + '（' + D.WANG_SHUAI_POWER[yongLevel] + '）');

    var rel;
    if (dayRel === 0) rel = '日辰比和（同' + D.WU_XING_NAME[dayElem] + '）';
    else if (dayRel === 1) rel = '日辰生体（' + D.WU_XING_NAME[dayElem] + '生' + D.WU_XING_NAME[tiElem] + '）';
    else if (dayRel === 2) rel = '日辰克体（' + D.WU_XING_NAME[dayElem] + '克' + D.WU_XING_NAME[tiElem] + '）';
    else if (dayRel === 3) rel = '体生日辰（' + D.WU_XING_NAME[tiElem] + '生' + D.WU_XING_NAME[dayElem] + '）';
    else rel = '体克日辰（' + D.WU_XING_NAME[tiElem] + '克' + D.WU_XING_NAME[dayElem] + '）';
    var adjText = adj > 0 ? '体气升一档' : (adj < 0 ? '体气降一档' : '体气不变');
    out.push('日辰：' + D.TIAN_GAN[g.day_gan] + D.DI_ZHI[g.day_zhi] + '（' + D.DI_ZHI[g.day_zhi] + D.WU_XING_NAME[dayElem] + '）→ '
      + rel + '，' + adjText + '，综合：' + (power === 2 ? '强' : (power === 1 ? '中' : '弱')));
    out.push('月建：' + D.DI_ZHI[g.month_zhi] + '月，月破在' + D.DI_ZHI[g.po_zhi] + '；旬空：' + D.DI_ZHI[g.kong1] + '、' + D.DI_ZHI[g.kong2]);
    out.push('纳甲：' + naJiaText(g, g));

    out.push('');
    out.push('五行全对比：');
    out.push(pad('位置', 6) + pad('卦', 4) + pad('五行', 6) + pad('与体', 20) + '断');
    out.push('--------------------------------------------------');
    elementRows(g).forEach(function (row) {
      out.push(pad(row[0], 6) + pad(row[1], 4) + pad(row[2], 6) + pad(row[3], 20) + row[4]);
    });
    out.push('断：' + judgeTiYong(g.ti, g.yong, power === 2 ? 0 : (power === 1 ? 2 : 3)));
    out.push('爻辞（' + yao + '）：' + D.YAO_CI[idx - 1][g.dong - 1]);
    out.push('小象：' + D.YAO_XIANG[idx - 1][g.dong - 1]);
    out.push('====================================================');
    return out.join('\n');
  }

  function renderYunText(g) {
    var out = [];
    var dt = g.dt;
    var ly = g.lunar_year, lm = g.lunar_month;
    var monthZhi = g.month_zhi;
    var idx = D.BI_GUA_NO[monthZhi];
    var yang = D.BI_GUA_YANG[monthZhi], yin = 6 - yang;
    var text;
    if (yang === 0) text = '纯阴之月，一阳将复';
    else if (yang === 6) text = '纯阳之月，一阴将生';
    else if (yang === 1) text = '一阳来复（1 阳 5 阴）';
    else if (yang === 5) text = '一阴始生（5 阳 1 阴）';
    else if (monthZhi <= 5) text = '阳长阶段（' + yang + ' 阳 ' + yin + ' 阴）';
    else text = '阴长阶段（' + yang + ' 阳 ' + yin + ' 阴）';

    out.push('================ 梅花易数 · 卦运（十二辟卦）================');
    out.push('公历：' + dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()) + ' '
      + pad2(dt.getHours()) + ':' + pad2(dt.getMinutes()) + ':' + pad2(dt.getSeconds()));
    out.push('农历：' + D.TIAN_GAN[(ly - 4) % 10] + D.DI_ZHI[(ly - 4) % 12] + '年 '
      + (g.is_leap ? '闰' : '') + D.YUE_MING[lm - 1] + D.RI_MING[g.lunar_day - 1] + ' '
      + D.DI_ZHI[shichenOf(dt.getHours()) - 1] + '时' + (g.switched ? '（子时换日）' : ''));
    out.push('月建：' + D.DI_ZHI[monthZhi] + '月（农历' + D.YUE_MING[lm - 1] + '）');
    out.push('');
    out.push('当值辟卦：' + D.GUA64_NAME[idx - 1]);
    out.push('卦辞：' + D.GUA_CI[idx - 1]);
    out.push('大象：' + D.GUA_XIANG[idx - 1]);
    out.push('卦象：' + yang + ' 阳 ' + yin + ' 阴 —— ' + text);
    out.push('');

    var qgIdx = guaQiIndex(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
    var qgNo = D.QG_SEQ[qgIdx];
    var wd = winterSolsticeDate(dt.getFullYear());
    var dkey = dt.getFullYear() * 10000 + (dt.getMonth() + 1) * 100 + dt.getDate();
    var wkey = wd[0] * 10000 + wd[1] * 100 + wd[2];
    if (dkey < wkey) { wd = winterSolsticeDate(dt.getFullYear() - 1); }
    var wday = daysFromCivil(wd[0], wd[1], wd[2]);
    var elapsed = daysFromCivil(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()) - wday;

    out.push('本月卦气：' + D.QG_MONTH[monthZhi].map(function (i) { return D.GUA64_NAME[i - 1]; }).join(' '));
    out.push('值日：冬至 ' + wd[0] + '-' + pad2(wd[1]) + '-' + pad2(wd[2]) + ' 起第 ' + elapsed + ' 日 → '
      + D.GUA64_NAME[qgNo - 1] + '（' + (qgIdx + 1) + '/60）');
    out.push('值日卦辞：' + D.GUA_CI[qgNo - 1]);
    out.push('值日大象：' + D.GUA_XIANG[qgNo - 1]);
    out.push('');
    out.push('十二辟卦（当月以【】标出）：');
    var line = '';
    for (var i = 0; i < 12; i++) {
      var item = D.BI_GUA_NAME[i] + '(' + D.BI_GUA_MONTH[i] + ')';
      if (i === monthZhi) item = '【' + item + '】';
      line += item + ' ';
      if (i === 5) { out.push(line); line = ''; }
    }
    out.push(line);
    out.push('====================================================');
    return out.join('\n');
  }

  /* ---------------- HTML 渲染 ---------------- */
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function hexagramHtml(shang, xia, dong) {
    var xb = 8 - xia, sb = 8 - shang;
    var html = '<div class="hex">';
    for (var i = 5; i >= 0; i--) {
      var bit = i < 3 ? ((xb >> (2 - i)) & 1) : ((sb >> (2 - (i - 3))) & 1);
      var moving = dong && (i === dong - 1);
      html += '<div class="hexline' + (moving ? ' moving' : '') + '">';
      if (bit) html += '<span class="bar"></span>';
      else html += '<span class="bar"></span><span class="bar"></span>';
      if (moving) html += '<em class="dot"></em>';
      html += '</div>';
    }
    html += '</div>';
    return html;
  }

  function elementTableHtml(g) {
    var rows = elementRows(g);
    var html = '<table class="elist"><thead><tr><th>位置</th><th>卦</th><th>五行</th><th>与体</th><th>断</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      html += '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td>' + esc(r[2])
        + '</td><td>' + esc(r[3]) + '</td><td>' + esc(r[4]) + '</td></tr>';
    });
    return html + '</tbody></table>';
  }

  function renderResult(g) {
    if (g.mode === 'yun') return renderYunResult(g);

    var idx = D.GUA64_INDEX[g.shang - 1][g.xia - 1];
    var hu = D.GUA64_INDEX[g.hu_shang - 1][g.hu_xia - 1];
    var bian = D.GUA64_INDEX[g.bian_shang - 1][g.bian_xia - 1];
    var yao = D.YAO_MING[g.dong - 1][g.yang];
    var tiElem = wuXingOf(g.ti), yongElem = wuXingOf(g.yong);
    var tiLevel = wangShuai(tiElem, g.season), yongLevel = wangShuai(yongElem, g.season);
    var dayElem = D.ZHI_ELEMENT[g.day_zhi];
    var dayRel = relationOf(dayElem, tiElem);
    var adj = (dayRel === 0 || dayRel === 1) ? 1 : ((dayRel === 2 || dayRel === 3) ? -1 : 0);
    var power = Math.max(0, Math.min(2, basePower(tiLevel) + adj));
    var powerText = power === 2 ? '强' : (power === 1 ? '中' : '弱');

    var meta = '';
    if (g.mode === 'time' || g.mode === 'shu') {
      var dt = g.dt;
      meta = '<div class="meta">'
        + '<span>公历 ' + dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()) + ' '
        + pad2(dt.getHours()) + ':' + pad2(dt.getMinutes()) + '</span>'
        + '<span>农历 ' + D.TIAN_GAN[(g.lunar_year - 4) % 10] + D.DI_ZHI[(g.lunar_year - 4) % 12] + '年 '
        + (g.is_leap ? '闰' : '') + D.YUE_MING[g.lunar_month - 1] + D.RI_MING[g.lunar_day - 1] + ' '
        + D.DI_ZHI[g.shi - 1] + '时' + (g.switched ? '（子时换日）' : '') + '</span>'
        + '<span>起卦数 年 ' + g.nian_zhi + ' · 月 ' + g.lunar_month + ' · 日 ' + g.lunar_day + ' · 时 ' + g.shi + (g.shu ? ' · 报数 ' + g.shu : '') + '</span>'
        + '</div>';
    } else if (g.mode === 'coin') {
      meta = '<div class="meta"><span>掷钱起卦 · 单动爻</span>'
        + '<span>农历 ' + D.TIAN_GAN[(g.lunar_year - 4) % 10] + D.DI_ZHI[(g.lunar_year - 4) % 12] + '年 '
        + (g.is_leap ? '闰' : '') + D.YUE_MING[g.lunar_month - 1] + D.RI_MING[g.lunar_day - 1] + ' '
        + D.DI_ZHI[g.shi - 1] + '时</span>'
        + '<span>起卦数 年 ' + g.nian_zhi + ' · 月 ' + g.lunar_month + ' · 日 ' + g.lunar_day + ' · 时 ' + g.shi + '</span></div>';
    } else {
      meta = '<div class="meta"><span>数字起卦 ' + g.n1 + ' / ' + g.n2 + '</span>'
        + '<span>上卦 ' + g.shang + ' · 下卦 ' + g.xia + ' · 动爻 ' + g.dong + '</span></div>';
    }

    var html = '<div class="result-head"><h2>' + esc(D.GUA64_NAME[idx - 1]) + '</h2>'
      + '<span class="badge">动爻 ' + esc(yao) + '</span></div>' + meta;

    html += '<div class="cards">';
    html += '<article class="card primary"><div class="card-top"><span class="tag">本卦</span>'
      + '<h3>' + esc(D.GUA64_NAME[idx - 1]) + '</h3></div>' + hexagramHtml(g.shang, g.xia, g.dong)
      + '<p class="ci">' + esc(D.GUA_CI[idx - 1]) + '</p>'
      + '<p class="small"><b>大象</b>' + esc(D.GUA_XIANG[idx - 1]) + '</p>'
      + '<p class="small"><b>彖辞</b>' + esc(D.GUA_TUAN[idx - 1]) + '</p></article>';

    html += '<article class="card"><div class="card-top"><span class="tag">互卦</span>'
      + '<h3>' + esc(D.GUA64_NAME[hu - 1]) + '</h3></div>' + hexagramHtml(g.hu_shang, g.hu_xia, 0)
      + '<p class="small"><b>过程</b>' + esc(mutualText(g)) + '</p></article>';

    html += '<article class="card"><div class="card-top"><span class="tag">变卦</span>'
      + '<h3>' + esc(D.GUA64_NAME[bian - 1]) + '</h3></div>' + hexagramHtml(g.bian_shang, g.bian_xia, 0)
      + '<p class="ci">' + esc(D.GUA_CI[bian - 1]) + '</p>'
      + '<p class="small"><b>结局</b>' + esc(bianText(g)) + '</p></article>';
    html += '</div>';

    html += '<div class="duan"><span class="tag">断</span><p>' + esc(judgeTiYong(g.ti, g.yong, power === 2 ? 0 : (power === 1 ? 2 : 3))) + '</p></div>';

    html += '<div class="grid2">';
    html += '<article class="box"><h4>体用</h4><p>体卦 <b>' + esc(D.BA_GUA[g.ti]) + '</b>（' + D.WU_XING[g.ti] + '）　用卦 <b>'
      + esc(D.BA_GUA[g.yong]) + '</b>（' + D.WU_XING[g.yong] + '）</p>'
      + '<p>卦气：农历' + esc(D.YUE_MING[g.lunar_month - 1]) + '·' + seasonName(g.season) + '（' + D.WU_XING_NAME[g.season] + '旺）月令 体'
      + D.WANG_SHUAI_NAME[tiLevel] + '(' + D.WANG_SHUAI_POWER[tiLevel] + ')，用'
      + D.WANG_SHUAI_NAME[yongLevel] + '(' + D.WANG_SHUAI_POWER[yongLevel] + ')</p></article>';

    var relText;
    if (dayRel === 0) relText = '日辰比和（同' + D.WU_XING_NAME[dayElem] + '）';
    else if (dayRel === 1) relText = '日辰生体（' + D.WU_XING_NAME[dayElem] + '生' + D.WU_XING_NAME[tiElem] + '）';
    else if (dayRel === 2) relText = '日辰克体（' + D.WU_XING_NAME[dayElem] + '克' + D.WU_XING_NAME[tiElem] + '）';
    else if (dayRel === 3) relText = '体生日辰（' + D.WU_XING_NAME[tiElem] + '生' + D.WU_XING_NAME[dayElem] + '）';
    else relText = '体克日辰（' + D.WU_XING_NAME[tiElem] + '克' + D.WU_XING_NAME[dayElem] + '）';
    html += '<article class="box"><h4>日辰 · 月建</h4>'
      + '<p>日辰 <b>' + esc(D.TIAN_GAN[g.day_gan] + D.DI_ZHI[g.day_zhi]) + '</b>（' + D.DI_ZHI[g.day_zhi] + D.WU_XING_NAME[dayElem] + '）→ '
      + esc(relText) + '，' + (adj > 0 ? '升一档' : (adj < 0 ? '降一档' : '不变')) + '，体气综合 <b>' + powerText + '</b></p>'
      + '<p>月建 ' + esc(D.DI_ZHI[g.month_zhi]) + '月，月破在' + esc(D.DI_ZHI[g.po_zhi]) + '；旬空 '
      + esc(D.DI_ZHI[g.kong1]) + '、' + esc(D.DI_ZHI[g.kong2]) + '</p>'
      + '<p class="small">纳甲：' + esc(naJiaText(g, g)) + '</p></article>';
    html += '</div>';

    html += '<article class="box"><h4>五行全对比</h4>' + elementTableHtml(g) + '</article>';

    html += '<div class="yao-box"><h4>动爻 · ' + esc(yao) + '</h4>'
      + '<p class="ci">' + esc(D.YAO_CI[idx - 1][g.dong - 1]) + '</p>'
      + '<p class="small"><b>小象</b>' + esc(D.YAO_XIANG[idx - 1][g.dong - 1]) + '</p></div>';

    return html;
  }

  function renderYunResult(g) {
    var dt = g.dt, ly = g.lunar_year, lm = g.lunar_month;
    var monthZhi = g.month_zhi;
    var idx = D.BI_GUA_NO[monthZhi];
    var yang = D.BI_GUA_YANG[monthZhi], yin = 6 - yang;
    var text;
    if (yang === 0) text = '纯阴之月，一阳将复';
    else if (yang === 6) text = '纯阳之月，一阴将生';
    else if (yang === 1) text = '一阳来复';
    else if (yang === 5) text = '一阴始生';
    else if (monthZhi <= 5) text = '阳长阶段';
    else text = '阴长阶段';

    var biTp = trigramsOf(idx);
    var html = '<div class="result-head"><h2>卦运 · ' + esc(D.GUA64_NAME[idx - 1]) + '</h2>'
      + '<span class="badge">' + yang + ' 阳 ' + yin + ' 阴</span></div>';
    html += '<div class="meta"><span>公历 ' + dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()) + '</span>'
      + '<span>农历 ' + D.TIAN_GAN[(ly - 4) % 10] + D.DI_ZHI[(ly - 4) % 12] + '年 '
      + (g.is_leap ? '闰' : '') + D.YUE_MING[lm - 1] + D.RI_MING[g.lunar_day - 1] + '时</span>'
      + '<span>月建 ' + D.DI_ZHI[monthZhi] + '月</span></div>';

    html += '<div class="cards"><article class="card primary"><div class="card-top"><span class="tag">当值辟卦</span>'
      + '<h3>' + esc(D.GUA64_NAME[idx - 1]) + '</h3></div>' + hexagramHtml(biTp[0], biTp[1], 0) + ''
      + '<p class="ci">' + esc(D.GUA_CI[idx - 1]) + '</p>'
      + '<p class="small"><b>大象</b>' + esc(D.GUA_XIANG[idx - 1]) + '</p>'
      + '<p class="small">' + yang + ' 阳 ' + yin + ' 阴 —— ' + text + '</p></article></div>';

    var qgIdx = guaQiIndex(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
    var qgNo = D.QG_SEQ[qgIdx];
    var wd = winterSolsticeDate(dt.getFullYear());
    var dkey = dt.getFullYear() * 10000 + (dt.getMonth() + 1) * 100 + dt.getDate();
    if (dkey < wd[0] * 10000 + wd[1] * 100 + wd[2]) wd = winterSolsticeDate(dt.getFullYear() - 1);
    var elapsed = daysFromCivil(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()) - daysFromCivil(wd[0], wd[1], wd[2]);

    html += '<div class="grid2"><article class="box"><h4>本月卦气</h4><p>'
      + D.QG_MONTH[monthZhi].map(function (i) { return esc(D.GUA64_NAME[i - 1]); }).join(' ') + '</p>'
      + '<p class="small">月建 ' + esc(D.DI_ZHI[monthZhi]) + '月</p></article>'
      + '<article class="box"><h4>卦气值日</h4><p>冬至 ' + wd[0] + '-' + pad2(wd[1]) + '-' + pad2(wd[2]) + ' 起第 <b>' + elapsed + '</b> 日</p>'
      + '<p>值日卦 <b>' + esc(D.GUA64_NAME[qgNo - 1]) + '</b>（' + (qgIdx + 1) + '/60）</p>'
      + '<p class="small">' + esc(D.GUA_CI[qgNo - 1]) + '</p></article></div>';

    html += '<article class="box"><h4>十二辟卦</h4><div class="bigua">';
    for (var i = 0; i < 12; i++) {
      html += '<div class="bigua-item' + (i === monthZhi ? ' on' : '') + '">'
        + '<span class="bn">' + esc(D.BI_GUA_NAME[i]) + '</span>'
        + '<span class="bm">' + esc(D.BI_GUA_MONTH[i]) + '</span></div>';
    }
    html += '</div></article>';

    return html;
  }

  /* ---------------- 掷钱（金钱卦） ---------------- */
  var COIN_NAMES = { 6: '老阴·动', 7: '少阳', 8: '少阴', 9: '老阳·动' };

  function coinTri(bits) { return 8 - bits; }
  function coinsForValue(v) {
    var n = v - 6, a = [];
    for (var i = 0; i < 3; i++) a.push(i < n ? 1 : 0);
    return a;
  }

  function coinToGua(lines) {
    var b = lines.map(function (l) { return l.value % 2 === 1 ? 1 : 0; });
    var nb = b.slice(), moving = [];
    lines.forEach(function (l, i) {
      if (l.value === 6 || l.value === 9) { nb[i] = 1 - nb[i]; moving.push(i + 1); }
    });
    return {
      b: b, nb: nb, moving: moving,
      shang: coinTri((b[3] << 2) | (b[4] << 1) | b[5]),
      xia: coinTri((b[0] << 2) | (b[1] << 1) | b[2]),
      hu_shang: coinTri((b[2] << 2) | (b[3] << 1) | b[4]),
      hu_xia: coinTri((b[1] << 2) | (b[2] << 1) | b[3]),
      bian_shang: coinTri((nb[3] << 2) | (nb[4] << 1) | nb[5]),
      bian_xia: coinTri((nb[0] << 2) | (nb[1] << 1) | nb[2])
    };
  }

  function hexFromBits(b, moving) {
    var html = '<div class="hex">';
    for (var i = 5; i >= 0; i--) {
      var mv = moving && moving.indexOf(i + 1) >= 0;
      html += '<div class="hexline' + (mv ? ' moving' : '') + '">';
      html += b[i] ? '<span class="bar"></span>' : '<span class="bar"></span><span class="bar"></span>';
      if (mv) html += '<em class="dot"></em>';
      html += '</div>';
    }
    return html + '</div>';
  }

  function coinGuaObject(lines) {
    var r = coinToGua(lines);
    var now = new Date();
    var base = castTime(now);
    var g = makeGua(r.shang, r.xia, r.moving[0]);
    g.mode = 'coin';
    g.dt = now;
    g.lunar_year = base.lunar_year;
    g.lunar_month = base.lunar_month;
    g.lunar_day = base.lunar_day;
    g.is_leap = base.is_leap;
    g.shi = base.shi;
    g.nian_zhi = base.nian_zhi;
    Object.assign(g, buildShiling(now.getFullYear(), now.getMonth() + 1, now.getDate(), base.lunar_month));
    return g;
  }

  function renderCoinText(lines) {
    var r = coinToGua(lines);
    var idx = D.GUA64_INDEX[r.shang - 1][r.xia - 1];
    var hu = D.GUA64_INDEX[r.hu_shang - 1][r.hu_xia - 1];
    var bian = D.GUA64_INDEX[r.bian_shang - 1][r.bian_xia - 1];
    var out = [];
    out.push('================ 梅花易数 · 掷钱起卦 ================');
    out.push('六爻（自下而上）：' + lines.map(function (l) { return l.value; }).join(' '));
    out.push('本卦：' + D.GUA64_NAME[idx - 1]);
    out.push('互卦：' + D.GUA64_NAME[hu - 1]);
    out.push('变卦：' + D.GUA64_NAME[bian - 1]);
    if (r.moving.length) {
      r.moving.forEach(function (pos) {
        out.push('动爻 ' + pos + '：' + D.YAO_MING[pos - 1][r.b[pos - 1]] + '：' + D.YAO_CI[idx - 1][pos - 1]);
      });
    } else {
      out.push('六爻皆静，以本卦卦辞断。');
    }
    out.push('====================================================');
    return out.join('\n');
  }

  function renderCoin(lines) {
    if (!lines || lines.length !== 6) {
      return '<div class="error">还没掷满六次（当前 ' + (lines ? lines.length : 0) + '/6）。</div>';
    }
    var r = coinToGua(lines);
    var idx = D.GUA64_INDEX[r.shang - 1][r.xia - 1];
    var hu = D.GUA64_INDEX[r.hu_shang - 1][r.hu_xia - 1];
    var bian = D.GUA64_INDEX[r.bian_shang - 1][r.bian_xia - 1];

    if (r.moving.length === 1) return renderResult(coinGuaObject(lines));

    var yaoNames = r.moving.map(function (pos) { return D.YAO_MING[pos - 1][r.b[pos - 1]]; }).join('、');
    var html = '<div class="result-head"><h2>' + esc(D.GUA64_NAME[idx - 1]) + '</h2>'
      + '<span class="badge">' + (r.moving.length ? '动爻 ' + esc(yaoNames) : '六爻皆静') + '</span></div>';
    html += '<div class="meta"><span>掷钱起卦 · 三枚铜钱六次</span>'
      + '<span>六爻 ' + lines.map(function (l) { return l.value; }).join(' · ') + '</span></div>';

    html += '<div class="cards">';
    html += '<article class="card primary"><div class="card-top"><span class="tag">本卦</span><h3>'
      + esc(D.GUA64_NAME[idx - 1]) + '</h3></div>' + hexFromBits(r.b, r.moving)
      + '<p class="ci">' + esc(D.GUA_CI[idx - 1]) + '</p>'
      + '<p class="small"><b>大象</b>' + esc(D.GUA_XIANG[idx - 1]) + '</p>'
      + '<p class="small"><b>彖辞</b>' + esc(D.GUA_TUAN[idx - 1]) + '</p></article>';

    html += '<article class="card"><div class="card-top"><span class="tag">互卦</span><h3>'
      + esc(D.GUA64_NAME[hu - 1]) + '</h3></div>' + hexFromBits(r.b, []) + '</article>';

    html += '<article class="card"><div class="card-top"><span class="tag">变卦</span><h3>'
      + esc(D.GUA64_NAME[bian - 1]) + '</h3></div>' + hexFromBits(r.nb, [])
      + '<p class="ci">' + esc(D.GUA_CI[bian - 1]) + '</p>'
      + '<p class="small"><b>大象</b>' + esc(D.GUA_XIANG[bian - 1]) + '</p></article>';
    html += '</div>';

    if (r.moving.length > 1) {
      html += '<div class="box"><h4>动爻爻辞</h4>';
      r.moving.forEach(function (pos) {
        html += '<div class="yao-row"><span class="yao-pos">第' + pos + '爻</span>'
          + '<span class="yao-name">' + esc(D.YAO_MING[pos - 1][r.b[pos - 1]]) + '</span>'
          + '<span class="yao-text">' + esc(D.YAO_CI[idx - 1][pos - 1]) + '</span></div>';
        html += '<p class="small"><b>小象</b>' + esc(D.YAO_XIANG[idx - 1][pos - 1]) + '</p>';
      });
      html += '</div>';
    } else {
      html += '<div class="box"><h4>六爻皆静</h4><p class="small">无动爻，以本卦卦辞、大象断之。</p></div>';
    }
    html += '<p class="small" style="margin-top:12px">多动爻按传统以卦象、卦辞与各动爻爻辞参断；单动爻时自动给出体用五行、卦气旺衰等梅花断法。</p>';
    return html;
  }
  /* ---------------- 浏览器 UI ---------------- */
  function initUI() {
    var state = { mode: 'time' };
    var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
    var panels = {
      time: document.getElementById('panel-time'),
      num: document.getElementById('panel-num'),
      yun: document.getElementById('panel-yun'),
      coin: document.getElementById('panel-coin')
    };
    var result = document.getElementById('result');
    var btn = document.getElementById('cast');

    function setMode(mode) {
      state.mode = mode;
      tabs.forEach(function (t) { t.classList.toggle('on', t.dataset.mode === mode); });
      Object.keys(panels).forEach(function (k) {
        if (!panels[k]) return;
        panels[k].classList.toggle('hide', k !== mode);
      });
      if (btn) btn.style.display = mode === 'coin' ? 'none' : '';
    }
    tabs.forEach(function (t) { t.addEventListener('click', function () { setMode(t.dataset.mode); }); });

    function nowLocalValue() {
      var d = new Date();
      var p = function (n) { return (n < 10 ? '0' : '') + n; };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
    }
    var timeInput = document.getElementById('time-input');
    var yunInput = document.getElementById('yun-input');
    timeInput.value = nowLocalValue();
    yunInput.value = nowLocalValue();
    document.getElementById('btn-now').addEventListener('click', function () { timeInput.value = nowLocalValue(); });
    document.getElementById('btn-yun-now').addEventListener('click', function () { yunInput.value = nowLocalValue(); });
    var numTime = document.getElementById('num-time');
    numTime.value = nowLocalValue();
    document.getElementById('btn-now2').addEventListener('click', function () { numTime.value = nowLocalValue(); });

    // 掷钱
    var coinLines = [];
    var coinsEl = document.getElementById('coins');
    var coinValEl = document.getElementById('coin-val');
    var slotsEl = document.getElementById('coin-slots');
    function drawCoinBoard(last) {
      var i;
      coinsEl.innerHTML = '';
      for (i = 0; i < 3; i++) {
        var c = document.createElement('span');
        c.className = 'coin';
        if (last) { c.classList.add(last.coins[i] ? 'front' : 'back'); c.textContent = last.coins[i] ? '正' : '反'; }
        else c.textContent = '—';
        coinsEl.appendChild(c);
      }
      coinValEl.textContent = last ? (last.value + ' · ' + COIN_NAMES[last.value]) : '';
      slotsEl.innerHTML = '';
      for (i = 5; i >= 0; i--) {
        var li = document.createElement('li');
        if (coinLines[i]) {
          var v = coinLines[i].value;
          li.innerHTML = '<b>第' + (i + 1) + '爻</b>' + v + ' ' + COIN_NAMES[v]
            + ((v === 6 || v === 9) ? ' <span class="mv">动</span>' : '');
        } else {
          li.innerHTML = '<b>第' + (i + 1) + '爻</b><span style="color:#b9ad97">未投</span>';
        }
        slotsEl.appendChild(li);
      }
    }
    function tossRound() {
      var coins = [], sum = 0;
      for (var i = 0; i < 3; i++) {
        var front = Math.random() < 0.5 ? 1 : 0;
        coins.push(front);
        sum += front ? 3 : 2;
      }
      return { coins: coins, value: sum };
    }
    function showCoinResult() {
      result.innerHTML = renderCoin(coinLines);
      result.dataset.text = renderCoinText(coinLines);
      result.classList.add('show');
      result.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function tossOne() {
      if (coinLines.length >= 6) return;
      var t = tossRound();
      coinLines.push(t);
      drawCoinBoard(t);
      if (coinLines.length === 6) showCoinResult();
    }
    function tossAll() {
      while (coinLines.length < 6) coinLines.push(tossRound());
      drawCoinBoard(coinLines[5]);
      showCoinResult();
    }
    function resetCoin() {
      coinLines = [];
      drawCoinBoard(null);
      result.innerHTML = '';
      result.dataset.text = '';
      result.classList.remove('show');
    }
    document.getElementById('coin-toss').addEventListener('click', tossOne);
    document.getElementById('coin-all').addEventListener('click', tossAll);
    document.getElementById('coin-reset').addEventListener('click', resetCoin);
    drawCoinBoard(null);

    btn.addEventListener('click', function () {
      if (state.mode === 'coin') { tossAll(); return; }
      try {
        var g = null;
        if (state.mode === 'time') {
          var v = timeInput.value;
          if (!v) { alert('请选择时间'); return; }
          g = castTime(new Date(v));
        } else if (state.mode === 'num') {
          var n1 = parseInt(document.getElementById('num1').value, 10);
          if (isNaN(n1)) { alert('请输入一个整数'); return; }
          g = castShu(n1, new Date(numTime.value || nowLocalValue()));
        } else {
          var vy = yunInput.value;
          if (!vy) { alert('请选择时间'); return; }
          g = castYun(new Date(vy));
        }
        if (!g) {
          result.innerHTML = '<div class="error">农历换算只支持 1901-02-19 ~ 2100-12-31，当前日期超出范围。</div>';
          return;
        }
        result.innerHTML = renderResult(g);
        result.dataset.text = renderText(g);
        result.classList.add('show');
        result.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (e) {
        result.innerHTML = '<div class="error">出错了：' + esc(e.message) + '</div>';
        result.classList.add('show');
      }
    });

    document.getElementById('copy-text').addEventListener('click', function () {
      var text = result.dataset.text || '';
      if (!text) return;
      navigator.clipboard.writeText(text).then(function () {
        var b = document.getElementById('copy-text');
        var old = b.textContent;
        b.textContent = '已复制';
        setTimeout(function () { b.textContent = old; }, 1200);
      });
    });

    setMode('time');

    // 支持深链：?mode=num&a=3&b=5 / ?mode=yun&t=2026-12-22T12:00 / ?mode=time&t=...&auto=1
    try {
      var q = new URLSearchParams(location.search);
      var m = q.get('mode');
      if (q.get('lines')) {
        var vals = q.get('lines').split(',').map(function (x) { return parseInt(x, 10); });
        if (vals.length === 6 && vals.every(function (v) { return v >= 6 && v <= 9; })) {
          coinLines = vals.map(function (v) { return { coins: coinsForValue(v), value: v }; });
          setMode('coin');
          drawCoinBoard(coinLines[5]);
          showCoinResult();
          return;
        }
      }
      if (m === 'num' || m === 'time' || m === 'yun' || m === 'coin') setMode(m);
      if (q.get('t')) { timeInput.value = q.get('t'); yunInput.value = q.get('t'); numTime.value = q.get('t'); }
      if (q.get('a') !== null) document.getElementById('num1').value = q.get('a');
      if (m || q.get('auto') === '1') btn.click();
    } catch (e) { /* 老浏览器忽略 */ }
  }

  var API = {
    castTime: castTime, castShu: castShu, castNumbers: castNumbers, castYun: castYun,
    coinToGua: coinToGua, renderCoin: renderCoin, renderCoinText: renderCoinText,
    renderText: renderText, renderResult: renderResult,
    data: D
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else {
    global.SuanGua = API;
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUI);
      else initUI();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

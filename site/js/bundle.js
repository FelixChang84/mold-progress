(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // site/js/seed.js
  var require_seed = __commonJS({
    "site/js/seed.js"(exports, module) {
      var PEOPLE = [
        { id: "tang", name: "\u5510\u660E\u59DA", role: "\u6A21\u5177\u4E3B\u7BA1", duty: "\u5EFA\u65B0\u6A21\u53F7 \xB7 \u786E\u8BA4\u5F00\u5DE5 \xB7 \u5BA1\u6279\u5916\u53D1 \xB7 \u653E\u8BD5\u6A21", color: "#1B5FBE", stage: "S1" },
        { id: "zhang", name: "\u5F20\u798F\u8F89", role: "\u8BBE\u8BA1\u7EC4\u957F", duty: "\u7ED3\u6784\u65B9\u6848 \xB7 \u5BA1\u56FE\u7B7E\u7F72 \xB7 \u70ED\u6D41\u9053\u70B9\u4F4D", color: "#6E56CF", stage: "S2" },
        { id: "he", name: "\u4F55\u5BB6\u4FCA", role: "\u8BBE\u8BA1\u52A9\u7406", duty: "\u62C6\u56FE \xB7 BOM \xB7 \u56FE\u7EB8\u4E0B\u53D1", color: "#8E74D8", stage: "S2" },
        { id: "zhangys", name: "\u5F20\u7389\u8BD7", role: "\u6587\u5458", duty: "\u91C7\u8D2D\u62A5\u4EF7 \xB7 \u786E\u8BA4\u54EA\u4E9B\u5DE5\u5E8F\u5916\u53D1 \xB7 \u53F0\u8D26", color: "#2C7F9E", stage: "S3" },
        { id: "luo", name: "\u7F57\u4E3D\u9752", role: "\u91C7\u8D2D", duty: "\u5916\u53D1\u4E0B\u5355 \xB7 \u5230\u8D27\u8DDF\u50AC \xB7 \u5BF9\u8D26", color: "#12876A", stage: "S3" },
        { id: "zhu", name: "\u6731\u8D85", role: "CNC\u7F16\u7A0B", duty: "\u5DE5\u827A\u8DEF\u7EBF \xB7 \u7A0B\u5F0F \xB7 \u94DC\u516C\u7535\u6781", color: "#B8791F", stage: "S4" },
        { id: "zhou", name: "\u5468\u5947", role: "\u94B3\u5DE5\u7EC4\u957F", duty: "\u5168\u6D41\u7A0B\u8DDF\u8E2A \xB7 \u94B3\u5DE5\u88C5\u914D \xB7 \u8BD5\u6A21\u6574\u6539", color: "#C0562A", stage: "S4" }
      ];
      var PEOPLE_MAP = {};
      PEOPLE.forEach(function(p) {
        PEOPLE_MAP[p.id] = p;
      });
      var QUOTA = 8;
      var GROUPS = [
        { code: "manager", name: "\u6A21\u5177\u4E3B\u7BA1" },
        { code: "design", name: "\u8BBE\u8BA1\u4EBA\u5458" },
        { code: "clerk", name: "\u6587\u5458" },
        { code: "buyer", name: "\u91C7\u8D2D" },
        { code: "fitter", name: "\u94B3\u5DE5\u7EC4\u957F" },
        { code: "cnc", name: "CNC \u7F16\u7A0B" }
      ];
      var STAGES = [
        { code: "S1", name: "\u5EFA\u6863\u5F00\u5DE5", role: "\u6A21\u5177\u4E3B\u7BA1", owner: "tang", hint: "\u5EFA\u6A21\u53F7 \xB7 \u5B9A T0 \xB7 \u786E\u8BA4\u5F00\u5DE5" },
        { code: "S2", name: "\u8BBE\u8BA1\u56FE\u7EB8", role: "\u8BBE\u8BA1\u7EC4", owner: "zhang", hint: "\u7ED3\u6784\u65B9\u6848 \xB7 3D \xB7 2D \xB7 \u5BA1\u56FE\u4E0B\u53D1" },
        { code: "S3", name: "\u62A5\u4EF7\u5B9A\u5916\u53D1", role: "\u6587\u5458 \xB7 \u91C7\u8D2D", owner: "zhangys", hint: "\u91C7\u8D2D\u62A5\u4EF7 \xB7 \u786E\u8BA4\u54EA\u4E9B\u5DE5\u5E8F\u5916\u53D1" },
        { code: "S4", name: "\u52A0\u5DE5\u6267\u884C", role: "\u672C\u5382 + \u5916\u53D1", owner: "zhou", hint: "\u94BB\u5B54 \xB7 \u8F66\u5E8A \xB7 CNC \xB7 \u653E\u7535 \xB7 \u7EBF\u5272" },
        { code: "S5", name: "\u94B3\u5DE5\u88C5\u914D", role: "\u94B3\u5DE5\u7EC4\u957F", owner: "zhou", hint: "\u914D\u6A21 \xB7 \u5408\u6A21 \xB7 \u98DE\u6A21" },
        { code: "S6", name: "\u8BD5\u6A21\u4EA4\u4ED8", role: "\u6A21\u5177\u4E3B\u7BA1", owner: "tang", hint: "T0 \u8BD5\u6A21 \xB7 \u6574\u6539\u95ED\u73AF" }
      ];
      var PROC = [
        { code: "Z1", name: "\u94BB\u5B54", short: "\u94BB\u5B54", w: 1, kind: "own", owner: "zhou", off: 0 },
        { code: "Z2", name: "\u8F66\u5E8A", short: "\u8F66\u5E8A", w: 1.5, kind: "own", owner: "zhou", off: 2 },
        { code: "Z3", name: "CNC", short: "CNC", w: 3, kind: "own", owner: "zhu", off: 4 },
        { code: "Z4", name: "\u94DC\u516C\u653E\u7535", short: "\u653E\u7535", w: 2.6, kind: "own", owner: "zhu", off: 7 },
        { code: "Z5", name: "\u6162\u8D70\u4E1D", short: "\u6162\u4E1D", w: 2.2, kind: "out", owner: "luo", off: 9 },
        { code: "Z6", name: "\u5FEB\u8D70\u4E1D", short: "\u5FEB\u4E1D", w: 1.6, kind: "out", owner: "luo", off: 11 },
        { code: "Z7", name: "\u94B3\u5DE5\u88C5\u914D", short: "\u88C5\u914D", w: 2.5, kind: "own", owner: "zhou", off: 14 }
      ];
      var PROC_MAP = {};
      PROC.forEach(function(p) {
        PROC_MAP[p.code] = p;
      });
      var DESIGN = [
        { code: "D1", name: "\u7ED3\u6784\u65B9\u6848 \xB7 \u8FDB\u80F6\u70B9\u786E\u8BA4", short: "\u7ED3\u6784\u65B9\u6848", owner: "zhang", off: 1, out: "\u65B9\u6848\u56FE \xB7 \u70B9\u4F4D\u56FE" },
        { code: "D2", name: "3D \u5206\u6A21\u8BBE\u8BA1", short: "3D \u5206\u6A21", owner: "he", off: 4, out: "3D \u56FE\u6863" },
        { code: "D3", name: "2D \u51FA\u56FE", short: "2D \u51FA\u56FE", owner: "he", off: 8, out: "2D \u96F6\u4EF6\u56FE" },
        { code: "D4", name: "\u5BA1\u56FE\u7B7E\u7F72 \xB7 \u56FE\u7EB8\u4E0B\u53D1", short: "\u5BA1\u56FE\u4E0B\u53D1", owner: "zhang", off: 12, out: "\u7B7E\u7F72\u7248\u56FE\u7EB8" }
      ];
      var BASE_NODES = [
        { code: "B1", name: "\u5916\u53D1\u4E0B\u5355", owner: "luo", off: 10 },
        { code: "B2", name: "\u4F9B\u5E94\u5546\u5236\u9020", owner: "luo", off: 12 },
        { code: "B3", name: "\u56DE\u5382\u5230\u8D27", owner: "zhou", off: 26 },
        { code: "B4", name: "\u56DE\u5382\u9A8C\u6536", owner: "zhou", off: 28 }
      ];
      var HR_NODES = [
        { code: "H1", name: "\u9009\u578B \xB7 \u70B9\u4F4D\u786E\u8BA4", owner: "zhang", off: 11 },
        { code: "H2", name: "\u5916\u53D1\u4E0B\u5355", owner: "luo", off: 13 },
        { code: "H3", name: "\u5236\u9020\u4EA4\u4ED8", owner: "luo", off: 26 },
        { code: "H4", name: "\u5230\u8D27\u8BD5\u538B\u9A8C\u6536", owner: "zhou", off: 30 }
      ];
      var TRIAL_NODES = [
        { code: "T1", name: "T0 \u8BD5\u6A21", owner: "tang", off: 52 },
        { code: "T2", name: "\u6574\u6539 \xB7 \u95ED\u73AF", owner: "zhou", off: 56 }
      ];
      var TPL_NAME = { A: "\u65B0\u5F00\u6A21", B: "\u5916\u53D1\u5F00\u6A21", C: "\u5171\u7528\u6539\u5236" };
      var CATS = [
        { code: "base", name: "\u6A21\u80DA" },
        { code: "hr", name: "\u70ED\u6D41\u9053" },
        { code: "design", name: "\u8BBE\u8BA1\u5916\u53D1" },
        { code: "wire", name: "\u7EBF\u5207\u5272" },
        { code: "cnc", name: "CNC / \u653E\u7535" },
        { code: "mold", name: "\u6574\u6A21\u5916\u53D1" },
        { code: "steel", name: "\u94A2\u6750" },
        { code: "std", name: "\u6807\u51C6\u4EF6" },
        { code: "heat", name: "\u70ED\u5904\u7406" },
        { code: "drill", name: "\u94BB\u5B54" },
        { code: "etch", name: "\u8680\u7EB9" },
        { code: "other", name: "\u5176\u4ED6\u5916\u534F" }
      ];
      var CAT_NAME = {};
      CATS.forEach(function(c) {
        CAT_NAME[c.code] = c.name;
      });
      var SUPPLIER_LIST = [
        { id: "sp-base", name: "\u91D1\u9510\u6A21\u80DA", short: "\u91D1\u9510", cat: "base", contact: "", phone: "", email: "3770636941@qq.com", addr: "", lead: 25, on: true },
        { id: "sp-base2", name: "\u6B27\u4F51\u6A21\u67B6", short: "\u6B27\u4F51", cat: "base", contact: "", phone: "", email: "zsg111@dgoymp.com", addr: "", lead: 20, on: true },
        { id: "sp-hr", name: "\u91D1\u9E3F\u70ED\u6D41\u9053", short: "\u91D1\u9E3F", cat: "hr", contact: "", phone: "", email: "jinhonghr168@163.com", addr: "", lead: 22, on: true },
        { id: "sp-ds", name: "\u6234\u7956\u8FEA", short: "\u6234\u7956\u8FEA", cat: "design", contact: "", phone: "", email: "", addr: "", lead: 12, on: true },
        { id: "sp-ds2", name: "\u738B\u6C38\u751F", short: "\u738B\u6C38\u751F", cat: "design", contact: "", phone: "", email: "", addr: "", lead: 15, on: true },
        { id: "sp-wire", name: "\u5929\u8D24\u7CBE\u5BC6\u7EC4\u4EF6", short: "\u5929\u8D24", cat: "wire", contact: "", phone: "", email: "zh6868qi@126.com", addr: "", lead: 3, on: true },
        { id: "sp-wire2", name: "\u94ED\u6377\u6162\u8D70\u4E1D", short: "\u94ED\u6377", cat: "wire", contact: "", phone: "", email: "1771167388@qq.com", addr: "", lead: 4, on: true },
        { id: "sp-wire3", name: "\u677E\u5B9D\u7EBF\u5272", short: "\u677E\u5B9D", cat: "wire", contact: "", phone: "", email: "tengfei16888@163.com", addr: "", lead: 3, on: true },
        { id: "sp-cnc", name: "\u65B0\u94ED\u6770", short: "\u65B0\u94ED\u6770", cat: "cnc", contact: "", phone: "", email: "mingyuejm@126.com", addr: "", lead: 5, on: true },
        { id: "sp-cnc2", name: "\u94ED\u5BCC\u65B0", short: "\u94ED\u5BCC\u65B0", cat: "cnc", contact: "", phone: "", email: "mfh81111930@126.com", addr: "", lead: 6, on: true },
        { id: "sp-cnc3", name: "\u5929\u8D24\u7CBE\u5BC6\u7EC4\u4EF6", short: "\u5929\u8D24", cat: "cnc", contact: "", phone: "", email: "zh6868qi@126.com", addr: "", lead: 4, on: true },
        { id: "sp-mold", name: "\u65B0\u94ED\u6770", short: "\u65B0\u94ED\u6770", cat: "mold", contact: "", phone: "", email: "mingyuejm@126.com", addr: "", lead: 45, on: true },
        { id: "sp-mold2", name: "\u94ED\u5BCC\u65B0", short: "\u94ED\u5BCC\u65B0", cat: "mold", contact: "", phone: "", email: "mfh81111930@126.com", addr: "", lead: 50, on: true },
        { id: "sp-mold3", name: "\u5929\u8D24\u7CBE\u5BC6\u7EC4\u4EF6", short: "\u5929\u8D24", cat: "mold", contact: "", phone: "", email: "zh6868qi@126.com", addr: "", lead: 40, on: true },
        { id: "sp-steel", name: "\u5BCC\u5174", short: "\u5BCC\u5174", cat: "steel", contact: "", phone: "", email: "", addr: "", lead: 7, on: true },
        { id: "sp-std", name: "\u71D5\u79C0", short: "\u71D5\u79C0", cat: "std", contact: "", phone: "", email: "", addr: "", lead: 5, on: true },
        { id: "sp-heat", name: "\u5BCC\u5174", short: "\u5BCC\u5174", cat: "heat", contact: "", phone: "", email: "", addr: "", lead: 4, on: true },
        { id: "sp-drill", name: "\u817E\u946B\u6DF1\u5B54\u94BB", short: "\u817E\u946B", cat: "drill", contact: "", phone: "", email: "", addr: "", lead: 3, on: true },
        { id: "sp-etch", name: "\u8680\u7EB9", short: "\u8680\u7EB9", cat: "etch", contact: "", phone: "", email: "", addr: "", lead: 6, on: true }
      ];
      var SUPPLIERS = {
        base: { id: "sp-base", name: "\u91D1\u9510\u6A21\u80DA", short: "\u91D1\u9510" },
        hr: { id: "sp-hr", name: "\u91D1\u9E3F\u70ED\u6D41\u9053", short: "\u91D1\u9E3F" },
        wire: { id: "sp-wire", name: "\u5929\u8D24\u7CBE\u5BC6\u7EC4\u4EF6", short: "\u5929\u8D24" },
        cnc: { id: "sp-cnc", name: "\u65B0\u94ED\u6770", short: "\u65B0\u94ED\u6770" },
        mold: { id: "sp-mold", name: "\u65B0\u94ED\u6770", short: "\u65B0\u94ED\u6770" }
      };
      var PROC_SUP_CAT = {
        Z1: ["drill", "cnc", "other"],
        Z2: ["cnc", "other"],
        Z3: ["cnc"],
        Z4: ["cnc"],
        Z5: ["wire"],
        Z6: ["wire"],
        Z7: ["other"]
      };
      var CAV_OPTIONS = ["1\xD72", "1\xD74", "1\xD78"];
      var BASE_OPTIONS = ["2530", "3035", "3540", "4045"];
      var MAT_OPTIONS = ["ABS", "PP", "PE", "POM", "PC", "PA", "PMMA"];
      var MOLDS = [
        { no: "SP26128", part: "\u4E0A\u76D6\u6D74\u5177", prod: "DM1390", mat: "ABS", cav: "1\xD72", tpl: "C", start: "2026-10-25", base: "2530", hr: false, note: "\u5171\u7528 SP26106/107 \u6A21\u80DA\uFF0C\u524D\u6A21\u9576\u4EF6\u4E0E SP26097 \u901A\u7528" },
        { no: "SP26129", part: "\u4E0A\u76D6", prod: "DF288", mat: "ABS", cav: "1\xD78", tpl: "B", start: "2026-10-25", base: "3540", hr: true, note: "\u5916\u53D1\u5F00\u6A21\uFF0C\u70ED\u6D41\u9053\u968F\u6A21\u7531\u5916\u53D1\u5382\u914D\u5957" },
        { no: "SP26130", part: "\u5BC6\u5C01\u76D6", prod: "DF288", mat: "PE", cav: "1\xD78", tpl: "C", start: "2026-11-08", base: "3540", hr: true, note: "\u5171\u7528 SP26110 \u6A21\u80DA" },
        { no: "SP26131", part: "\u4E2D\u675F\u5916\u58F3", prod: "DF288", mat: "PP", cav: "1\xD78", tpl: "A", start: "2026-11-08", base: "3540", hr: true, note: "\u65B0\u5F00\u6A21\uFF0C8 \u70B9\u9488\u9600\u8FDB\u80F6" },
        { no: "SP26132", part: "\u87BA\u6746\u6599\u676F", prod: "DF288", mat: "POM", cav: "1\xD78", tpl: "A", start: "2026-11-08", base: "3540", hr: true, note: "\u65B0\u5F00\u6A21" },
        { no: "SP26133", part: "\u6599\u676F\u63A8\u677F", prod: "DF288", mat: "PP", cav: "1\xD78", tpl: "A", start: "2026-11-08", base: "3540", hr: true, note: "\u65B0\u5F00\u6A21" },
        { no: "SP26134", part: "\u65CB\u8F6C\u5E95\u5EA7", prod: "DF288", mat: "PP", cav: "1\xD78", tpl: "A", start: "2026-11-08", base: "3540", hr: true, note: "\u65B0\u5F00\u6A21" },
        { no: "SP26135", part: "\u4E0B\u5E95", prod: "DF288", mat: "ABS", cav: "1\xD78", tpl: "B", start: "2026-10-27", base: "3540", hr: true, note: "\u5916\u53D1\u5F00\u6A21\uFF1B\u70ED\u6D41\u9053\u70B9\u4F4D\u5F85\u5BA2\u6237\u786E\u8BA4\uFF0C\u6574\u6761\u70ED\u6D41\u9053\u5DF2\u6302\u8D77" },
        { no: "SP26136", part: "\u4E0B\u5E95\u6D74\u5177", prod: "DM1284", mat: "ABS", cav: "1\xD72", tpl: "C", start: "2026-10-26", base: "2530", hr: false, note: "\u5171\u7528 SP26128 \u6A21\u80DA" },
        { no: "SP26137", part: "\u5341\u5B57\u9762\u677F", prod: "DZ18080", mat: "ABS", cav: "1\xD74", tpl: "A", start: "2026-11-18", base: "3035", hr: false, note: "\u65B0\u5F00\u6A21" },
        { no: "SP26138", part: "\u5341\u5B57\u5E95\u677F", prod: "DZ18080", mat: "ABS", cav: "1\xD74", tpl: "A", start: "2026-11-18", base: "3035", hr: false, note: "\u65B0\u5F00\u6A21" },
        { no: "SP26139", part: "T\u5B57\u9762\u677F", prod: "DZ18081", mat: "ABS", cav: "1\xD74", tpl: "A", start: "2026-11-18", base: "3035", hr: false, note: "\u65B0\u5F00\u6A21" },
        { no: "SP26140", part: "T\u5B57\u5E95\u677F", prod: "DZ18081", mat: "ABS", cav: "1\xD74", tpl: "A", start: "2026-11-18", base: "3035", hr: false, note: "\u65B0\u5F00\u6A21" },
        { no: "SP26141", part: "L\u5B57\u9762\u677F", prod: "DZ18082", mat: "ABS", cav: "1\xD74", tpl: "A", start: "2026-11-18", base: "3035", hr: false, note: "\u65B0\u5F00\u6A21" },
        { no: "SP26142", part: "L\u5B57\u5E95\u677F", prod: "DZ18082", mat: "ABS", cav: "1\xD74", tpl: "A", start: "2026-11-18", base: "3035", hr: false, note: "\u65B0\u5F00\u6A21" }
      ];
      function partsOf(mold) {
        var names;
        if (mold.cav === "1\xD78") names = ["\u578B\u8154", "\u578B\u82AF", "\u884C\u4F4D", "\u659C\u9876", "\u9576\u4EF6"];
        else if (mold.cav === "1\xD74") names = ["\u578B\u8154", "\u578B\u82AF", "\u884C\u4F4D", "\u9576\u4EF6"];
        else names = ["\u578B\u8154", "\u578B\u82AF", "\u9576\u4EF6"];
        return names.map(function(n, i) {
          var out;
          if (mold.tpl === "B") out = true;
          else out = n === "\u884C\u4F4D" || n === "\u659C\u9876" || n === "\u9576\u4EF6";
          return {
            name: n,
            key: mold.no + "|" + n,
            idx: i,
            off: i * 2,
            mode: out ? "out" : "own",
            modeText: out ? "\u5916\u53D1\u52A0\u5DE5" : "\u672C\u5382\u81EA\u52A0\u5DE5",
            sup: mold.tpl === "B" ? SUPPLIERS.mold : SUPPLIERS.cnc,
            keyPart: n === "\u578B\u8154" || n === "\u578B\u82AF"
          };
        });
      }
      module.exports = {
        PEOPLE,
        PEOPLE_MAP,
        QUOTA,
        GROUPS,
        STAGES,
        PROC,
        PROC_MAP,
        DESIGN,
        BASE_NODES,
        HR_NODES,
        TRIAL_NODES,
        SUPPLIERS,
        SUPPLIER_LIST,
        CATS,
        CAT_NAME,
        PROC_SUP_CAT,
        CAV_OPTIONS,
        BASE_OPTIONS,
        MAT_OPTIONS,
        TPL_NAME,
        MOLDS,
        partsOf
      };
    }
  });

  // site/js/util.js
  var require_util = __commonJS({
    "site/js/util.js"(exports, module) {
      function pad(n) {
        return n < 10 ? "0" + n : "" + n;
      }
      function fmt(d) {
        return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
      }
      function parse(s) {
        var p = String(s).split("-");
        return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
      }
      function addDays(s, n) {
        var d = parse(s);
        d.setDate(d.getDate() + n);
        return fmt(d);
      }
      function md(s) {
        return s.slice(5).replace("-", "/");
      }
      function now() {
        var d = /* @__PURE__ */ new Date();
        return fmt(d) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
      }
      function today() {
        return fmt(/* @__PURE__ */ new Date());
      }
      function diffDays(a, b) {
        return Math.round((parse(b) - parse(a)) / 864e5);
      }
      module.exports = {
        fmt,
        addDays,
        md,
        now,
        today,
        diffDays,
        parse
      };
    }
  });

  // site/js/perm.js
  var require_perm = __commonJS({
    "site/js/perm.js"(exports, module) {
      var GROUP = {
        tang: "manager",
        zhang: "design",
        he: "design",
        zhangys: "clerk",
        luo: "buyer",
        zhu: "cnc",
        zhou: "fitter"
      };
      var GROUP_NAME = {
        manager: "\u6A21\u5177\u4E3B\u7BA1",
        design: "\u8BBE\u8BA1\u4EBA\u5458",
        clerk: "\u6587\u5458",
        buyer: "\u91C7\u8D2D",
        cnc: "CNC \u7F16\u7A0B",
        fitter: "\u94B3\u5DE5\u7EC4\u957F",
        guest: "\u672A\u5206\u914D\u5C97\u4F4D"
      };
      var CAPS = {
        create: {
          ids: ["tang", "zhang", "he"],
          groups: ["manager", "design"],
          text: "\u4E3B\u7BA1 / \u8BBE\u8BA1\u4EBA\u5458",
          label: "\u65B0\u5EFA\u6A21\u53F7",
          module: "\u5EFA\u6863"
        },
        delMold: {
          ids: ["tang", "zhang", "he"],
          groups: ["manager", "design"],
          text: "\u4E3B\u7BA1 / \u8BBE\u8BA1\u4EBA\u5458",
          label: "\u5220\u9664\u6A21\u53F7",
          module: "\u5EFA\u6863"
        },
        editInfo: {
          ids: ["zhangys", "tang"],
          groups: ["clerk", "manager"],
          text: "\u6587\u5458 / \u4E3B\u7BA1",
          label: "\u6863\u6848\u4FE1\u606F\u767B\u8BB0",
          module: "\u6863\u6848"
        },
        design: {
          ids: ["zhang", "he", "tang"],
          groups: ["design", "manager"],
          text: "\u8BBE\u8BA1\u4EBA\u5458 / \u4E3B\u7BA1",
          label: "\u8BBE\u8BA1\u786E\u8BA4\u4E0E\u5916\u53D1",
          module: "\u8BBE\u8BA1"
        },
        progress: {
          ids: ["tang", "zhang", "he"],
          groups: ["manager", "design"],
          text: "\u4E3B\u7BA1 / \u8BBE\u8BA1\u4EBA\u5458",
          label: "\u7F16\u8F91\u52A0\u5DE5\u8FDB\u5EA6",
          module: "\u8FDB\u5EA6"
        },
        /* 零件工序：主管、设计、钳工都能推进当前步骤 */
        step: {
          ids: ["tang", "zhang", "he", "zhou"],
          groups: ["manager", "design", "fitter"],
          text: "\u4E3B\u7BA1 / \u8BBE\u8BA1 / \u94B3\u5DE5",
          label: "\u66F4\u65B0\u52A0\u5DE5\u6B65\u9AA4",
          module: "\u8FDB\u5EA6"
        },
        mode: {
          ids: ["tang", "zhang", "he"],
          groups: ["manager", "design"],
          text: "\u4E3B\u7BA1 / \u8BBE\u8BA1\u4EBA\u5458",
          label: "\u6807\u6CE8\u5DE5\u5E8F\u627F\u63A5\u65B9",
          module: "\u8FDB\u5EA6"
        },
        /* 零件与工序：所有岗位都能新建零件，改名 / 删除由服务端再验一次本人登录密码 */
        intake: {
          ids: [],
          groups: ["manager", "design", "clerk", "buyer", "cnc", "fitter"],
          text: "\u5168\u4F53\u6210\u5458",
          label: "\u65B0\u5EFA / \u6539\u5220\u96F6\u4EF6",
          module: "\u8FDB\u5EA6"
        },
        assign: {
          ids: ["zhangys", "luo"],
          groups: ["clerk", "buyer"],
          text: "\u6587\u5458 / \u91C7\u8D2D",
          label: "\u4F9B\u5E94\u5546\u5206\u6D3E",
          module: "\u4F9B\u5E94"
        },
        flow: {
          ids: ["zhou"],
          groups: ["fitter"],
          text: "\u94B3\u5DE5\u7EC4\u957F",
          label: "\u6807\u8BB0\u6D41\u8F6C",
          module: "\u8FDB\u5EA6"
        },
        supplier: {
          ids: ["tang", "zhang", "he", "luo"],
          groups: ["manager", "design", "buyer"],
          text: "\u4E3B\u7BA1 / \u8BBE\u8BA1 / \u91C7\u8D2D",
          label: "\u4F9B\u5E94\u5546\u540D\u5F55\u7EF4\u62A4",
          module: "\u4F9B\u5E94"
        }
      };
      var SCOPE = {
        manager: { molds: "all", label: "\u5168\u90E8\u6A21\u53F7", short: "\u5168\u90E8\u6A21\u53F7" },
        design: { molds: "all", label: "\u5168\u90E8\u6A21\u53F7", short: "\u5168\u90E8\u6A21\u53F7" },
        clerk: { molds: "all", label: "\u5168\u90E8\u6A21\u53F7", short: "\u5168\u90E8\u6A21\u53F7" },
        buyer: { molds: "all", label: "\u5168\u90E8\u6A21\u53F7", short: "\u5168\u90E8\u6A21\u53F7" },
        cnc: { molds: "working", label: "\u4EC5\u5DF2\u4E0B\u6599\u52A0\u5DE5\u7684\u6A21\u53F7", short: "\u4EC5\u52A0\u5DE5\u4E2D\u6A21\u53F7" },
        fitter: { molds: "working", label: "\u4EC5\u5DF2\u4E0B\u6599\u52A0\u5DE5\u7684\u6A21\u53F7", short: "\u4EC5\u52A0\u5DE5\u4E2D\u6A21\u53F7" },
        guest: { molds: "working", label: "\u4EC5\u5DF2\u4E0B\u6599\u52A0\u5DE5\u7684\u6A21\u53F7", short: "\u4EC5\u52A0\u5DE5\u4E2D\u6A21\u53F7" }
      };
      function groupOf(userId) {
        return GROUP[userId] || "guest";
      }
      function registerGroup(userId, g) {
        if (!userId) return;
        GROUP[userId] = GROUP_NAME[g] ? g : "guest";
      }
      function groupList() {
        var out = [];
        Object.keys(GROUP_NAME).forEach(function(g) {
          if (g === "guest") return;
          out.push({ code: g, name: GROUP_NAME[g] });
        });
        return out;
      }
      function groupName(g) {
        return GROUP_NAME[g] || "\u534F\u4F5C\u6210\u5458";
      }
      function scopeOf(userId) {
        var g = groupOf(userId);
        return SCOPE[g] || SCOPE.manager;
      }
      function allows(userId, act) {
        var c = CAPS[act];
        if (!c) return true;
        if (c.ids.indexOf(userId) >= 0) return true;
        var g = groupOf(userId);
        return !!(c.groups && c.groups.indexOf(g) >= 0);
      }
      function capsOf(userId) {
        var on = [];
        var off = [];
        Object.keys(CAPS).forEach(function(k) {
          var c = CAPS[k];
          var row = { key: k, label: c.label, module: c.module, who: c.text };
          if (allows(userId, k)) on.push(row);
          else off.push(row);
        });
        return { on, off };
      }
      function moldInScope(userId, stat) {
        if (!stat) return false;
        if (scopeOf(userId).molds === "all") return true;
        if (stat.designDone) return true;
        var s4 = stat.stages && stat.stages[3];
        return !!(s4 && s4.pct > 0);
      }
      module.exports = {
        GROUP,
        GROUP_NAME,
        CAPS,
        SCOPE,
        groupOf,
        registerGroup,
        groupList,
        groupName,
        scopeOf,
        allows,
        capsOf,
        moldInScope
      };
    }
  });

  // site/js/store.js
  var require_store = __commonJS({
    "site/js/store.js"(exports, module) {
      var seed = require_seed();
      var u = require_util();
      var perm = require_perm();
      var KEY = "mold_mp_state_v1";
      var VER = 5;
      var ST_TEXT = { todo: "\u672A\u5F00\u59CB", doing: "\u8FDB\u884C\u4E2D", done: "\u5DF2\u5B8C\u6210", blk: "\u963B\u585E" };
      var ST_CLASS = { todo: "st-wait", doing: "st-run", done: "st-done", blk: "st-blk" };
      var DOT_CLASS = { todo: "dot", doing: "dot dot-doing", done: "dot dot-done", blk: "dot dot-blk" };
      var NEXT = { todo: "doing", doing: "done", done: "blk", blk: "todo" };
      var PERM = perm.CAPS;
      var cache = null;
      var API_BASE = typeof window !== "undefined" && window.WB_API_BASE || "";
      var baseline = { row_ver: 0, has: false };
      var CSRF_RE = /(?:^|;\s*)(?:__Host-)?wb_csrf=([^;]*)/;
      var csrfTok = "";
      var unauthHandler = null;
      var authUser = null;
      function readCsrfCookie() {
        try {
          var m = CSRF_RE.exec(document.cookie || "");
          return m ? decodeURIComponent(m[1]) : "";
        } catch (e) {
          return "";
        }
      }
      function setCsrf(v) {
        csrfTok = v || "";
      }
      function getCsrf() {
        return csrfTok || readCsrfCookie();
      }
      function onUnauth(fn) {
        unauthHandler = fn;
      }
      function api(method, path, body, opts) {
        opts = opts || {};
        var opt = {
          method,
          // 同源默认就带 cookie；显式 include 是为了本地跨端口的联调也能带上
          credentials: "include",
          headers: {}
        };
        if (method !== "GET" && method !== "HEAD") {
          var t = getCsrf();
          if (t) opt.headers["X-CSRF-Token"] = t;
        }
        if (body !== void 0) {
          opt.headers["Content-Type"] = "application/json";
          opt.body = JSON.stringify(body);
        }
        return fetch(API_BASE + path, opt).then(function(r) {
          return r.json().catch(function() {
            return {};
          }).then(function(j) {
            if (r.status === 401 && !opts.noAuth) {
              if (!opts.silent && unauthHandler) {
                try {
                  unauthHandler();
                } catch (e) {
                }
              }
              var err = new Error(j && j.error || "\u767B\u5F55\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
              err.unauth = true;
              err.data = j;
              throw err;
            }
            return j;
          });
        });
      }
      function login(uid, pwd) {
        return api("POST", "/api/login", { uid, pwd }, { noAuth: true }).then(function(r) {
          if (r && r.ok) {
            setCsrf(r.csrf);
            setAuthUser(r.uid, r.name, r.grp);
            return { ok: true, uid: r.uid, name: r.name, grp: r.grp, exp: r.exp };
          }
          return { ok: false, error: r && r.error || "\u767B\u5F55\u5931\u8D25" };
        }).catch(function(e) {
          return { ok: false, error: e && e.message || "\u7F51\u7EDC\u5F02\u5E38\uFF0C\u65E0\u6CD5\u8FDE\u63A5\u540E\u7AEF" };
        });
      }
      function setAuthUser(uid, name, grp) {
        authUser = uid ? { uid, name: name || uid, grp: grp || "guest" } : null;
        if (authUser) {
          perm.registerGroup(uid, authUser.grp);
          var s = state();
          if (s.user !== uid) s.user = uid;
        }
        return authUser;
      }
      function getAuthUser() {
        return authUser;
      }
      function logout() {
        return api("POST", "/api/logout").then(function() {
          authUser = null;
          csrfTok = "";
          return { ok: true };
        }).catch(function() {
          authUser = null;
          csrfTok = "";
          return { ok: true };
        });
      }
      function whoami(opts) {
        opts = opts || {};
        return api("GET", "/api/whoami", void 0, { silent: !!opts.silent }).then(function(r) {
          if (r && r.ok) {
            setCsrf(r.csrf);
            setAuthUser(r.uid, r.name, r.grp);
            return r;
          }
          return null;
        }).catch(function() {
          return null;
        });
      }
      function roster() {
        return fetch(API_BASE + "/api/roster", { credentials: "include" }).then(function(r) {
          return r.json();
        }).then(function(r) {
          return r && r.ok && r.members ? r.members : [];
        }).catch(function() {
          return [];
        });
      }
      function changePwd(oldPwd, nextPwd) {
        return api("POST", "/api/pwd", { old: oldPwd, next: nextPwd }).then(function(r) {
          return r && r.ok ? { ok: true, msg: r.msg || "\u5BC6\u7801\u5DF2\u66F4\u65B0" } : { ok: false, msg: r && r.error || "\u4FEE\u6539\u5931\u8D25" };
        }).catch(function(e) {
          return { ok: false, msg: e && e.message ? e.message : "\u7F51\u7EDC\u5F02\u5E38" };
        });
      }
      function createAccount(o) {
        o = o || {};
        return api("POST", "/api/accounts", { uid: o.uid, name: o.name, grp: o.grp, pwd: o.pwd }).then(function(r) {
          return r && r.ok ? { ok: true } : { ok: false, msg: r && r.error || "\u5EFA\u53F7\u5931\u8D25" };
        }).catch(function(e) {
          return { ok: false, msg: e && e.message ? e.message : "\u7F51\u7EDC\u5F02\u5E38" };
        });
      }
      function resetPwd(uid, pwd) {
        return api("POST", "/api/accounts/pwd", { uid, pwd }).then(function(r) {
          return r && r.ok ? { ok: true, msg: r.msg || "\u5BC6\u7801\u5DF2\u91CD\u7F6E" } : { ok: false, msg: r && r.error || "\u91CD\u7F6E\u5931\u8D25" };
        }).catch(function(e) {
          return { ok: false, msg: e && e.message ? e.message : "\u7F51\u7EDC\u5F02\u5E38" };
        });
      }
      function mergeInto(s, remote) {
        if (!remote) return;
        var k2;
        for (k2 in s) {
          if (Object.prototype.hasOwnProperty.call(s, k2)) delete s[k2];
        }
        for (k2 in remote) {
          if (Object.prototype.hasOwnProperty.call(remote, k2)) s[k2] = remote[k2];
        }
      }
      function sync() {
        return {
          ready: function() {
            return { ok: true };
          },
          session: function() {
            return api("GET", "/api/health").then(function(r) {
              if (r && r.ok) return { session: { user: { name: "\u56E2\u961F\u6210\u5458" } }, error: null };
              return { session: null, error: r && r.error || "\u540E\u7AEF\u4E0D\u53EF\u8FBE" };
            }).catch(function() {
              return { session: null, error: "\u540E\u7AEF\u4E0D\u53EF\u8FBE" };
            });
          },
          membership: function() {
            var s = state();
            if (authUser && authUser.uid) {
              return Promise.resolve({
                person_id: authUser.uid,
                name: authUser.name,
                role_group: authUser.grp
              });
            }
            var p = seed.PEOPLE_MAP[s.user] || seed.PEOPLE[0];
            return Promise.resolve({ person_id: p.id, name: p.name, role_group: perm.groupOf(p.id) });
          },
          hasBaseline: function() {
            return baseline.has;
          },
          flush: function(s) {
            return api("POST", "/api/commit", { row_ver: baseline.row_ver, data: s }).then(function(r) {
              if (r && r.ok) {
                baseline.row_ver = r.row_ver;
                baseline.has = true;
                return { ok: true, changed: 1, conflict: 0 };
              }
              if (r && r.conflict) {
                baseline.row_ver = r.current.row_ver;
                baseline.has = true;
                mergeInto(s, r.current.data);
                return { ok: true, changed: 0, conflict: 1 };
              }
              return { ok: false, error: r && r.error || "\u63D0\u4EA4\u5931\u8D25" };
            });
          },
          pullAll: function() {
            return api("GET", "/api/state").then(function(r) {
              if (r && r.ok && r.data) {
                baseline.row_ver = r.row_ver;
                baseline.has = true;
                return [{ data: r.data, row_ver: r.row_ver }];
              }
              return [];
            });
          },
          applyAll: function(s, rows) {
            var row = rows && rows[0];
            if (row && row.data) mergeInto(s, row.data);
            return { app_state: row ? row.row_ver : 0 };
          },
          setBaseline: function(s, vmap) {
            baseline.row_ver = vmap && vmap.app_state || baseline.row_ver;
            baseline.has = true;
          },
          seedAll: function(s) {
            return api("POST", "/api/commit", { row_ver: 0, data: s }).then(function(r) {
              if (r && r.ok) {
                baseline.row_ver = r.row_ver;
                baseline.has = true;
                return { ok: true, seeded: 1 };
              }
              if (r && r.conflict) {
                baseline.row_ver = r.current.row_ver;
                baseline.has = true;
                mergeInto(s, r.current.data);
                return { ok: true, seeded: 0, conflict: true };
              }
              return { ok: false, error: r && r.error || "\u521D\u59CB\u5316\u5931\u8D25" };
            });
          },
          bind: function(personId, name, g) {
            return Promise.resolve({ person_id: personId, name, role_group: g });
          },
          signIn: function() {
            return Promise.reject(new Error("\u7F51\u9875\u7248\u65E0\u9700\u767B\u5F55"));
          },
          signOut: function() {
            return Promise.resolve();
          },
          touch: function() {
            return Promise.resolve();
          }
        };
      }
      var cloudState = {
        status: "idle",
        // 本地模式下固定落到 off
        text: "\u672C\u5730\u6A21\u5F0F",
        user: null,
        // { name, avatarUrl }
        member: null,
        // { person_id, name, role_group }
        at: "",
        error: "",
        changed: 0,
        conflict: 0
      };
      var flushTimer = null;
      var flushPending = false;
      var hydrating = null;
      var member = null;
      function cloudInfo() {
        var out = {};
        Object.keys(cloudState).forEach(function(k2) {
          out[k2] = cloudState[k2];
        });
        out.statusText = {
          idle: "\u672A\u8FDE\u63A5",
          off: "\u672C\u673A\u5B58\u6863",
          guest: "\u672A\u767B\u5F55",
          unbound: "\u672A\u7ED1\u5B9A\u5C97\u4F4D",
          on: "\u5DF2\u540C\u6B65",
          error: "\u540C\u6B65\u5931\u8D25",
          busy: "\u540C\u6B65\u4E2D"
        }[cloudState.status] || "\u672A\u8FDE\u63A5";
        return out;
      }
      function setCloud(patch) {
        Object.keys(patch).forEach(function(k2) {
          cloudState[k2] = patch[k2];
        });
      }
      function scheduleFlush(s) {
        if (!cloudState.status || cloudState.status === "off" || cloudState.status === "idle") return;
        if (cloudState.status === "guest" || cloudState.status === "unbound") return;
        if (!sync().hasBaseline()) return;
        flushPending = true;
        if (flushTimer) return;
        flushTimer = setTimeout(function() {
          flushTimer = null;
          flushPending = false;
          runFlush(state());
        }, 500);
      }
      function runFlush(s) {
        setCloud({ status: "busy" });
        return sync().flush(s, s.user).then(function(r) {
          if (!r.ok) {
            setCloud({ status: "error", error: r.error || "\u540C\u6B65\u5931\u8D25" });
            return r;
          }
          setCloud({
            status: "on",
            error: "",
            at: u.now(),
            changed: r.changed || 0,
            conflict: r.conflict || 0
          });
          if (r.conflict) {
            cache = s;
            write(s);
            wx.showToast({ title: r.conflict + " \u6761\u88AB\u540C\u4E8B\u6539\u8FC7\uFF0C\u5DF2\u53D6\u4E91\u7AEF\u6700\u65B0", icon: "none", duration: 2600 });
          }
          return r;
        }, function(e) {
          setCloud({ status: "error", error: e && e.message || "\u540C\u6B65\u5931\u8D25" });
          return { ok: false };
        });
      }
      function hydrate(force) {
        var s = state();
        var sm = sync();
        var st = sm.ready();
        if (!st.ok) {
          setCloud({ status: "off", text: "\u672C\u5730\u6A21\u5F0F\uFF08\u6570\u636E\u5B58\u672C\u673A\uFF09", error: "" });
          return Promise.resolve(cloudInfo());
        }
        if (hydrating && !force) return hydrating;
        var gate = Promise.resolve();
        try {
          var app = getApp();
          if (app && app.authReady && typeof app.authReady.then === "function") gate = app.authReady;
        } catch (e) {
        }
        hydrating = gate.then(function() {
          return sm.session();
        }).then(function(r) {
          if (r.error || !r.session) {
            setCloud({ status: "guest", text: "\u672A\u767B\u5F55\u4E91\u670D\u52A1", user: null, member: null, error: "" });
            return cloudInfo();
          }
          setCloud({ status: "busy", text: "\u6B63\u5728\u6821\u9A8C\u8EAB\u4EFD", user: r.session.user || null, error: "" });
          return sm.membership().then(function(m) {
            if (!m) {
              setCloud({ status: "unbound", text: "\u767B\u5F55\u6210\u529F\uFF0C\u8BF7\u7ED1\u5B9A\u5C97\u4F4D" });
              return cloudInfo();
            }
            s.user = m.person_id;
            member = m;
            setCloud({ member: m });
            var pre = sm.hasBaseline() ? sm.flush(s, s.user) : Promise.resolve({ ok: true });
            return pre.then(function() {
              return sm.pullAll();
            }).then(function(rows) {
              if (!rows || !rows.length) {
                return sm.seedAll(s, s.user).then(function(r2) {
                  cache = s;
                  write(s);
                  setCloud({ status: "on", text: "\u5DF2\u628A\u672C\u5730\u57FA\u7EBF\u5199\u5165\u4E91\u7AEF", at: u.now(), changed: r2.seeded || 0 });
                  return cloudInfo();
                });
              }
              var vmap = sm.applyAll(s, rows);
              if (authUser && authUser.uid) s.user = authUser.uid;
              var supChanged = s.supVer !== SUP_VER;
              if (supChanged) migrateSups(s);
              var partsChanged = s.partsVer !== PARTS_VER;
              if (partsChanged) migrateParts(s);
              cache = s;
              write(s);
              sm.setBaseline(s, vmap);
              if (supChanged || partsChanged) scheduleFlush(s);
              setCloud({ status: "on", text: "\u5DF2\u4E0E\u4E91\u7AEF\u540C\u6B65", at: u.now(), changed: 0 });
              return cloudInfo();
            });
          });
        }).then(function(info) {
          hydrating = null;
          return info;
        }, function(e) {
          hydrating = null;
          setCloud({ status: "error", error: e && e.message || "\u4E91\u670D\u52A1\u8FDE\u63A5\u5931\u8D25" });
          return cloudInfo();
        });
        return hydrating;
      }
      function bindMember(personId) {
        var p = seed.PEOPLE_MAP[personId];
        if (!p) return Promise.reject(new Error("\u672A\u77E5\u5C97\u4F4D"));
        var g = perm.groupOf(personId);
        return sync().bind(personId, p.name, g).then(function(row) {
          member = row || { person_id: personId, name: p.name, role_group: g };
          var s = state();
          s.user = personId;
          commit(s);
          setCloud({ status: "on", member, text: "\u5C97\u4F4D\u5DF2\u7ED1\u5B9A" });
          return hydrate(true);
        });
      }
      function cloudSignIn(redirectPath) {
        return sync().signIn(redirectPath || "pages/workbench/workbench");
      }
      function cloudSignOut() {
        return sync().signOut().then(function() {
          member = null;
          setCloud({ status: "guest", member: null, user: null, text: "\u5DF2\u9000\u51FA\u4E91\u670D\u52A1" });
          return cloudInfo();
        });
      }
      function cloudRetry() {
        return hydrate(true);
      }
      function deny(act) {
        var r = canDo(act);
        if (r.ok) return null;
        return { ok: false, msg: "\u300C" + (PERM[act] ? PERM[act].label : act) + "\u300D\u7531" + r.text + "\u8D1F\u8D23\uFF0C\u5F53\u524D\u8EAB\u4EFD\u65E0\u6743\u9650" };
      }
      function k(no, id) {
        return no + "|" + id;
      }
      function coef(st) {
        return st === "done" ? 1 : st === "doing" ? 0.5 : 0;
      }
      function bootstrap() {
        var s = read();
        if (!s) {
          s = initState();
          write(s);
        }
        cache = s;
        if (s.supVer !== SUP_VER) {
          migrateSups(s);
          write(s);
        }
        if (s.partsVer !== PARTS_VER) {
          migrateParts(s);
          write(s);
        }
        registerExtras(s);
        return s;
      }
      function registerExtras(s) {
        s = s || state();
        (s.extra || []).forEach(function(p) {
          if (p && p.id) perm.registerGroup(p.id, p.group || "fitter");
        });
      }
      function read() {
        try {
          var s = wx.getStorageSync(KEY);
          if (s && s.v === VER && s.t) return s;
        } catch (e) {
        }
        return null;
      }
      function write(s) {
        try {
          wx.setStorageSync(KEY, s);
        } catch (e) {
        }
      }
      function put(t, key, st, extra) {
        t[key] = {
          st,
          v: 0,
          by: "system",
          at: "",
          mode: extra && extra.mode ? extra.mode : "own",
          sup: extra && extra.sup ? extra.sup : "",
          // 基线里已完成的节点带上"计划完成日"，否则齐套卡会全是「未记录」
          doneAt: st === "done" && extra && extra.doneAt ? extra.doneAt : "",
          flow: false,
          flowAt: ""
        };
      }
      function initTasks(t, m, fresh) {
        var today = u.today();
        var isB = m.tpl === "B";
        var shift = isB ? 4 : 0;
        function pick(plan) {
          if (fresh) return "todo";
          return plan < today ? "done" : plan === today ? "doing" : "todo";
        }
        put(t, k(m.no, "G1"), fresh ? "todo" : m.start <= today ? "done" : "todo");
        seed.DESIGN.forEach(function(n) {
          var plan = u.addDays(m.start, n.off);
          put(t, k(m.no, n.code), pick(plan), { doneAt: plan });
        });
        put(t, k(m.no, "G3"), pick(u.addDays(m.start, 13)));
        seed.BASE_NODES.forEach(function(n) {
          var plan = u.addDays(m.start, n.off + shift);
          put(t, k(m.no, n.code), pick(plan), { mode: "out", sup: seed.SUPPLIERS.base.name, doneAt: plan });
        });
        if (m.hr) {
          seed.HR_NODES.forEach(function(n) {
            var plan = u.addDays(m.start, n.off + shift);
            put(t, k(m.no, n.code), pick(plan), { mode: "out", sup: seed.SUPPLIERS.hr.name, doneAt: plan });
          });
        }
        seed.partsOf(m).forEach(function(p) {
          seed.PROC.forEach(function(pr) {
            var plan = u.addDays(m.start, 13 + p.off + pr.off + shift);
            var mode, sup;
            if (p.mode === "out") {
              mode = "out";
              sup = p.sup.name;
            } else if (pr.kind === "out") {
              mode = "out";
              sup = seed.SUPPLIERS.wire.name;
            } else {
              mode = "own";
              sup = "";
            }
            put(t, k(m.no, "P:" + p.name + ":" + pr.code), pick(plan), { mode, sup, doneAt: plan });
          });
        });
        seed.TRIAL_NODES.forEach(function(n) {
          var plan = u.addDays(m.start, n.off);
          put(t, k(m.no, n.code), pick(plan), { doneAt: plan });
        });
      }
      function ensureTasks(t, m) {
        var need = {};
        put(need, k(m.no, "G1"), "todo");
        seed.DESIGN.forEach(function(n) {
          put(need, k(m.no, n.code), "todo");
        });
        put(need, k(m.no, "G3"), "todo");
        seed.BASE_NODES.forEach(function(n) {
          put(need, k(m.no, n.code), "todo", { mode: "out", sup: seed.SUPPLIERS.base.name });
        });
        if (m.hr) {
          seed.HR_NODES.forEach(function(n) {
            put(need, k(m.no, n.code), "todo", { mode: "out", sup: seed.SUPPLIERS.hr.name });
          });
        }
        moldPartsFor(m).forEach(function(p) {
          seed.PROC.forEach(function(pr) {
            put(need, k(m.no, "P:" + p.name + ":" + pr.code), "todo", {
              mode: p.mode === "out" || pr.kind === "out" ? "out" : "own",
              sup: p.mode === "out" ? p.sup.name : pr.kind === "out" ? seed.SUPPLIERS.wire.name : ""
            });
          });
        });
        seed.TRIAL_NODES.forEach(function(n) {
          put(need, k(m.no, n.code), "todo");
        });
        Object.keys(need).forEach(function(key) {
          if (!t[key]) t[key] = need[key];
        });
      }
      function initSuppliers() {
        return seed.SUPPLIER_LIST.map(function(s) {
          return {
            id: s.id,
            name: s.name,
            short: s.short,
            cat: s.cat,
            catName: seed.CAT_NAME[s.cat] || "\u5176\u4ED6\u5916\u534F",
            contact: s.contact,
            phone: s.phone,
            email: s.email || "",
            addr: s.addr || "",
            lead: s.lead,
            on: s.on !== false
          };
        });
      }
      var SUP_VER = 2;
      var SUP_SEED_IDS = {
        "sp-base": 1,
        "sp-base2": 1,
        "sp-hr": 1,
        "sp-hr2": 1,
        "sp-ds": 1,
        "sp-ds2": 1,
        "sp-wire": 1,
        "sp-wire2": 1,
        "sp-wire3": 1,
        "sp-cnc": 1,
        "sp-cnc2": 1,
        "sp-cnc3": 1,
        "sp-mold": 1,
        "sp-mold2": 1,
        "sp-mold3": 1,
        "sp-steel": 1,
        "sp-steel2": 1,
        "sp-std": 1,
        "sp-heat": 1,
        "sp-drill": 1,
        "sp-etch": 1
      };
      function migrateSups(s) {
        if (!s) return s;
        if (s.supVer === SUP_VER) return s;
        var keep = (s.sups || []).filter(function(x) {
          return x && !SUP_SEED_IDS[x.id];
        });
        s.sups = initSuppliers().concat(keep);
        s.supVer = SUP_VER;
        return s;
      }
      var PARTS_VER = 1;
      function pid(no, i) {
        return "pt-" + no + "-" + i;
      }
      function legacyParts(m, s) {
        s = s || state();
        var extra = s.parts && s.parts[m.no] || [];
        var seen = {};
        var out = [];
        seed.partsOf(m).forEach(function(p) {
          seen[p.name] = 1;
          out.push({ name: p.name, mode: p.mode === "out" ? "out" : "own", keyPart: !!p.keyPart });
        });
        extra.forEach(function(p) {
          if (!p || !p.name || seen[p.name]) return;
          seen[p.name] = 1;
          out.push({ name: p.name, mode: p.mode === "out" ? "out" : "own", keyPart: !!p.keyPart });
        });
        return out;
      }
      function migrateParts(s) {
        if (!s) return s;
        if (s.partsVer === PARTS_VER) return s;
        if (!s.moldParts || typeof s.moldParts !== "object") s.moldParts = {};
        var del = s.moldDel || {};
        var all = seed.MOLDS.concat(s.molds || []);
        var self = s;
        all.forEach(function(m) {
          if (!m || !m.no || del[m.no]) return;
          if (Array.isArray(self.moldParts[m.no])) return;
          var list = legacyParts(m, self).map(function(p, i) {
            return { id: pid(m.no, i), name: p.name, mode: p.mode, keyPart: !!p.keyPart };
          });
          if (!list.length) list.push({ id: pid(m.no, 0), name: "\u6A21\u4EC1", mode: "own", keyPart: true });
          self.moldParts[m.no] = list;
        });
        s.partsVer = PARTS_VER;
        return s;
      }
      function initAssign(list) {
        var ag = {};
        list.forEach(function(m) {
          ag[m.no] = {
            base: { mode: "out", sup: m.tpl === "B" ? "sp-mold" : "sp-base" },
            hr: m.hr ? { mode: "out", sup: "sp-hr" } : null
          };
        });
        return ag;
      }
      function initState() {
        var t = {};
        seed.MOLDS.forEach(function(m) {
          initTasks(t, m, false);
        });
        function blockChain(no, ids, blockIdx) {
          ids.forEach(function(id, i) {
            var key = k(no, id);
            if (!t[key]) return;
            if (i === blockIdx) t[key].st = "blk";
            else if (i > blockIdx) t[key].st = "todo";
          });
        }
        blockChain("SP26135", ["H1", "H2", "H3", "H4"], 0);
        blockChain("SP26130", ["P:\u884C\u4F4D:Z5", "P:\u884C\u4F4D:Z6", "P:\u884C\u4F4D:Z7"], 0);
        var docs = {};
        seed.MOLDS.forEach(function(m) {
          var out = m.tpl === "B";
          docs[m.no] = {
            designDone: false,
            designOut: out,
            designSup: out ? "sp-mold" : "",
            designBy: out ? "\u5F20\u798F\u8F89" : "",
            designAt: "",
            createdBy: "\u5510\u660E\u59DA",
            createdAt: u.md(m.start),
            extra: 0
          };
        });
        ["SP26131", "SP26132", "SP26133", "SP26134", "SP26128", "SP26130"].forEach(function(no) {
          if (!docs[no]) return;
          docs[no].designDone = true;
          docs[no].designBy = "\u5F20\u798F\u8F89";
          docs[no].designAt = u.md(u.addDays(findStart(no), 13)) + " 09:40";
        });
        return {
          v: VER,
          t,
          molds: [],
          // 主管新建的模号（seed 里的是基线）
          docs,
          // 每套模的设计整体标记与建档人
          ag: initAssign(seed.MOLDS),
          // 模胚 / 热流道供应商分派
          parts: {},
          // 已废弃：老版本的手工补录零件，迁移后并入 moldParts
          moldParts: {},
          // 每套模的零件清单（可维护），新模号默认一件「模仁」
          partsVer: 0,
          // 0 = 还没迁移，bootstrap 时按老口径铺一份
          sups: initSuppliers(),
          // 供应商名录（可增改）
          supVer: SUP_VER,
          // 默认供应商名录版本，升级时用来判断是否需要替换
          rev: {},
          revs: [],
          logs: [],
          reqs: [],
          extra: [],
          // 自建成员（内置 7 人之外）
          quota: seed.QUOTA || 8,
          // 协作名额上限，可在「协作成员」页改
          pwds: {},
          // 已废弃：密码改由服务端 accounts 表托管，此处仅为兼容旧数据
          moldDel: {},
          // 已删除模号（seed 基线无法物理删除，用标记隐藏）
          user: "zhang"
        };
      }
      function findStart(no) {
        var hit = null;
        seed.MOLDS.forEach(function(m) {
          if (m.no === no) hit = m.start;
        });
        return hit || u.today();
      }
      function state() {
        if (!cache) cache = bootstrap();
        return cache;
      }
      function commit(s) {
        cache = s;
        write(s);
        scheduleFlush(s);
      }
      function taskOf(key) {
        return state().t[key] || { st: "todo", v: 0, by: "", at: "", mode: "own", sup: "", doneAt: "", flow: false };
      }
      function agg(items, keyOf, planOf, wOf) {
        var done = 0, doing = 0, blk = 0, over = 0, cur = null;
        var sum = 0, wsum = 0;
        items.forEach(function(it) {
          var s = taskOf(keyOf(it)).st;
          var w = wOf ? wOf(it) : 1;
          wsum += w;
          sum += w * coef(s);
          if (s === "done") {
            done++;
          } else {
            if (!cur) cur = it;
            if (s === "doing") doing++;
            if (s === "blk") blk++;
            if (planOf && planOf(it) < u.today()) over++;
          }
        });
        return {
          total: items.length,
          done,
          doing,
          blk,
          over,
          cur,
          pct: wsum ? Math.round(sum / wsum * 100) : 0
        };
      }
      function moldStat(mold) {
        var no = mold.no;
        var isB = mold.tpl === "B";
        var shift = isB ? 4 : 0;
        var design = agg(seed.DESIGN, function(n) {
          return k(no, n.code);
        }, function(n) {
          return u.addDays(mold.start, n.off);
        });
        var base = agg(seed.BASE_NODES, function(n) {
          return k(no, n.code);
        }, function(n) {
          return u.addDays(mold.start, n.off + shift);
        });
        var hr = null;
        if (mold.hr) {
          hr = agg(seed.HR_NODES, function(n) {
            return k(no, n.code);
          }, function(n) {
            return u.addDays(mold.start, n.off + shift);
          });
        }
        var parts = moldPartsFor(mold);
        var procItems = [];
        parts.forEach(function(p) {
          seed.PROC.forEach(function(pr) {
            if (pr.code === "Z7") return;
            procItems.push({ p, pr });
          });
        });
        var partsAgg = agg(procItems, function(it) {
          return k(no, "P:" + it.p.name + ":" + it.pr.code);
        }, function(it) {
          return u.addDays(mold.start, 13 + it.p.off + it.pr.off + shift);
        }, function(it) {
          return it.pr.w;
        });
        var asmItems = parts.map(function(p) {
          return { p, pr: seed.PROC_MAP.Z7 };
        });
        var asm = agg(asmItems, function(it) {
          return k(no, "P:" + it.p.name + ":Z7");
        }, function(it) {
          return u.addDays(mold.start, 13 + it.p.off + it.pr.off + shift);
        });
        var trial = agg(seed.TRIAL_NODES, function(n) {
          return k(no, n.code);
        }, function(n) {
          return u.addDays(mold.start, n.off);
        });
        var g1 = taskOf(k(no, "G1")).st;
        var g3 = taskOf(k(no, "G3")).st;
        var raw = [
          { pct: g1 === "done" ? 100 : 0, blk: g1 === "blk" ? 1 : 0, over: 0, cur: null },
          design,
          { pct: g3 === "done" ? 100 : 0, blk: g3 === "blk" ? 1 : 0, over: 0, cur: null },
          partsAgg,
          asm,
          trial
        ];
        var stages = seed.STAGES.map(function(s, i2) {
          var r = raw[i2];
          var st2 = r.blk ? "blk" : r.pct >= 100 ? "done" : r.pct > 0 ? "doing" : "todo";
          return {
            code: s.code,
            name: s.name,
            role: s.role,
            hint: s.hint,
            pct: r.pct,
            st: st2,
            stText: st2 === "done" ? "\u5DF2\u5B8C\u6210" : st2 === "doing" ? "\u8FDB\u884C\u4E2D" : st2 === "blk" ? "\u963B\u585E" : "\u672A\u5F00\u59CB",
            stCls: ST_CLASS[st2],
            num: i2 + 1
          };
        });
        var curStage = null;
        for (var i = 0; i < stages.length; i++) {
          if (stages[i].st !== "done") {
            curStage = stages[i];
            break;
          }
        }
        var comps = [
          { w: 18, p: design.pct, on: true },
          { w: 12, p: base.pct, on: true },
          { w: 10, p: hr ? hr.pct : 0, on: !!hr },
          { w: 45, p: partsAgg.pct, on: true },
          { w: 8, p: asm.pct, on: true },
          { w: 7, p: trial.pct, on: true }
        ];
        var num = 0, den = 0;
        comps.forEach(function(c) {
          if (!c.on) return;
          num += c.w * c.p;
          den += c.w;
        });
        var pct = den ? Math.round(num / den) : 0;
        var blkAll = stages.filter(function(s) {
          return s.st === "blk";
        }).length + base.blk + (hr ? hr.blk : 0);
        var overAll = design.over + base.over + (hr ? hr.over : 0) + partsAgg.over + asm.over + trial.over;
        var ours = 0, outs = 0;
        parts.forEach(function(p) {
          var allOut = true, allOwn = true;
          seed.PROC.forEach(function(pr) {
            var md = taskOf(k(no, "P:" + p.name + ":" + pr.code)).mode;
            if (md === "out") allOwn = false;
            else allOut = false;
          });
          if (allOut) outs++;
          else if (allOwn) ours++;
          else ours++;
        });
        var st = blkAll ? "blk" : pct >= 100 ? "done" : pct > 0 ? "run" : "wait";
        var blkAt = "";
        if (blkAll) {
          var T = state().t;
          var rank = { G1: 0, D1: 1, D2: 2, D3: 3, D4: 4, G3: 5, B1: 6, B2: 7, B3: 8, B4: 9, H1: 10, H2: 11, H3: 12, H4: 13, T1: 90, T2: 91 };
          var best = null;
          var bestRank = 999;
          Object.keys(T).forEach(function(key) {
            if (key.indexOf(no + "|") !== 0) return;
            if (T[key].st !== "blk") return;
            var id = key.slice(no.length + 1);
            var r = rank[id];
            if (r === void 0) r = 40;
            if (r < bestRank) {
              bestRank = r;
              best = key;
            }
          });
          blkAt = best ? keyName(best) : "";
        }
        var doc = (state().docs || {})[no] || {};
        var backCnt = 0, asmCnt = 0;
        parts.forEach(function(p) {
          var allBack = true;
          for (var j = 0; j < seed.PROC.length - 1; j++) {
            if (taskOf(k(no, "P:" + p.name + ":" + seed.PROC[j].code)).st !== "done") {
              allBack = false;
              break;
            }
          }
          if (allBack) backCnt++;
          if (taskOf(k(no, "P:" + p.name + ":Z7")).st === "done") asmCnt++;
        });
        var t0 = doc.t0 || u.addDays(mold.start, 58);
        return {
          no: mold.no,
          part: mold.part,
          prod: mold.prod,
          mat: mold.mat,
          cav: mold.cav,
          tpl: mold.tpl,
          tplName: isB ? "\u5916\u53D1\u5F00\u6A21" : mold.tpl === "C" ? "\u5171\u7528\u6539\u5236" : "\u65B0\u5F00\u6A21",
          base: mold.base,
          note: mold.note,
          hr: !!mold.hr,
          start: mold.start,
          startTxt: u.md(mold.start),
          t0,
          t0Txt: u.md(t0),
          pct,
          st,
          stText: st === "run" ? "\u5728\u5236" : st === "done" ? "\u5DF2\u4EA4\u4ED8" : st === "blk" ? "\u963B\u585E" : "\u5F85\u5F00\u5DE5",
          stCls: st === "run" ? "st-run" : st === "done" ? "st-done" : st === "blk" ? "st-blk" : "st-wait",
          stages,
          curStage: curStage ? curStage.name : "\u5DF2\u4EA4\u4ED8",
          curStageCode: curStage ? curStage.code : "S6",
          curRole: curStage ? curStage.role : "\u2014",
          design,
          baseAgg: base,
          hrAgg: hr,
          partsAgg,
          asmAgg: asm,
          trialAgg: trial,
          blk: blkAll,
          blkAt,
          over: overAll,
          partsTotal: parts.length,
          partsOwn: ours,
          partsOut: outs,
          // 设计确认（设计人员标记）
          designDone: !!doc.designDone,
          designOut: !!doc.designOut,
          designSupId: doc.designSup || "",
          designSupName: doc.designSup ? supName(doc.designSup) : "",
          designBy: doc.designBy || "",
          designAt: doc.designAt || "",
          designTxt: doc.designOut ? "\u8BBE\u8BA1\u5916\u53D1" : "\u672C\u5382\u8BBE\u8BA1",
          // 齐套与装配（钳工组长跟踪）
          backCount: backCnt,
          asmCount: asmCnt,
          allBack: parts.length > 0 && backCnt === parts.length,
          allAsm: parts.length > 0 && asmCnt === parts.length,
          isNew: (state().molds || []).some(function(x) {
            return x.no === mold.no;
          }),
          barCls: blkAll ? "bar-fill bar-blk" : overAll ? "bar-fill bar-wn" : pct >= 100 ? "bar-fill bar-ok" : "bar-fill"
        };
      }
      function allMolds() {
        var s = state();
        var ov = s.moldOv || {};
        var del = s.moldDel || {};
        var base = seed.MOLDS.map(function(m) {
          return ov[m.no] ? merge(merge({}, m), ov[m.no]) : m;
        });
        return base.concat(s.molds || []).filter(function(m) {
          return !del[m.no];
        });
      }
      function allStats() {
        return allMolds().map(moldStat);
      }
      function visibleMolds() {
        var uid = state().user;
        return allMolds().filter(function(m) {
          return perm.moldInScope(uid, moldStat(m));
        });
      }
      function visibleStats() {
        return visibleMolds().map(moldStat);
      }
      function listMolds() {
        return visibleStats();
      }
      function groups() {
        var map = {};
        var order = [];
        visibleStats().forEach(function(s) {
          if (!map[s.prod]) {
            map[s.prod] = { prod: s.prod, parts: [], list: [], sum: 0, count: 0 };
            order.push(s.prod);
          }
          map[s.prod].parts.push(s.part);
          map[s.prod].list.push(s);
          map[s.prod].sum += s.pct;
          map[s.prod].count++;
        });
        return order.map(function(p) {
          var g = map[p];
          g.pct = Math.round(g.sum / g.count);
          g.partTxt = g.parts.join(" \xB7 ");
          return g;
        });
      }
      function findByNo(no) {
        var hit = null;
        allMolds().forEach(function(m) {
          if (m.no === no) hit = m;
        });
        return hit;
      }
      function supList() {
        return state().sups || [];
      }
      function supById(id) {
        var hit = null;
        supList().forEach(function(s) {
          if (s.id === id) hit = s;
        });
        return hit;
      }
      function supName(id) {
        var s = supById(id);
        return s ? s.name : "";
      }
      function supOptions(cats, withOwn) {
        var names = [];
        var ids = [];
        if (withOwn) {
          names.push("\u672C\u5382\u81EA\u52A0\u5DE5");
          ids.push("");
        }
        supList().forEach(function(s) {
          if (!s.on) return;
          if (cats && cats.length && cats.indexOf(s.cat) < 0) return;
          names.push(s.name);
          ids.push(s.id);
        });
        return { names, ids };
      }
      function suppliers(cat) {
        var byCat = {};
        supList().forEach(function(s) {
          if (!byCat[s.cat]) byCat[s.cat] = [];
          byCat[s.cat].push({
            id: s.id,
            name: s.name,
            short: s.short,
            cat: s.cat,
            catName: s.catName,
            contact: s.contact,
            phone: s.phone,
            email: s.email || "",
            addr: s.addr || "",
            lead: s.lead,
            on: s.on,
            stText: s.on ? "\u5408\u4F5C\u4E2D" : "\u5DF2\u505C\u7528",
            stCls: s.on ? "st-done" : "st-wait"
          });
        });
        var groups2 = [];
        seed.CATS.forEach(function(c) {
          if (cat && cat !== "all" && c.code !== cat) return;
          var list = byCat[c.code] || [];
          if (list.length) groups2.push({ code: c.code, name: c.name, list });
        });
        var total = 0, off = 0;
        supList().forEach(function(s) {
          total++;
          if (!s.on) off++;
        });
        return { groups: groups2, total, off, cats: seed.CATS };
      }
      var SUP_ERR_NOBODY = "\u672A\u8BC6\u522B\u5230\u64CD\u4F5C\u4EBA\uFF0C\u8BF7\u8FD4\u56DE\u9996\u9875\u91CD\u65B0\u9009\u62E9\u8EAB\u4EFD\u5E76\u767B\u5F55";
      var SUP_ERR_NOPERM = "\u5F53\u524D\u5C97\u4F4D\u65E0\u4F9B\u5E94\u5546\u7EF4\u62A4\u6743\u9650\uFF08\u4EC5\u4E3B\u7BA1 / \u8BBE\u8BA1 / \u91C7\u8D2D \u53EF\u64CD\u4F5C\uFF09";
      function supGuard(op, pwd) {
        if (!authUser || !authUser.uid) return SUP_ERR_NOBODY;
        if (!perm.allows(authUser.uid, "supplier")) return SUP_ERR_NOPERM;
        if (op !== "add" && !pwd) return "\u8BF7\u8F93\u5165\u4F60\u672C\u4EBA\u7684\u767B\u5F55\u5BC6\u7801";
        return null;
      }
      function supplierOp(op, id, patch, pwd) {
        var bad = supGuard(op, pwd);
        if (bad) return Promise.resolve({ ok: false, msg: bad });
        var body = { op, row_ver: baseline.row_ver };
        if (id) body.id = id;
        if (patch) body.patch = patch;
        if (pwd) body.pwd = pwd;
        return api("POST", "/api/supplier/op", body).then(function(r) {
          if (r && r.ok) {
            baseline.row_ver = r.row_ver;
            baseline.has = true;
            var s = state();
            if (Array.isArray(r.sups)) s.sups = r.sups;
            if (Array.isArray(r.logs)) s.logs = r.logs;
            s.supVer = SUP_VER;
            cache = s;
            write(s);
            return { ok: true, msg: r.msg || "\u5DF2\u4FDD\u5B58", sync: r.sync || { status: "unknown" } };
          }
          if (r && r.conflict && r.current) {
            baseline.row_ver = r.current.row_ver;
            baseline.has = true;
            if (r.current.data) {
              var cur = state();
              mergeInto(cur, r.current.data);
              if (authUser && authUser.uid) cur.user = authUser.uid;
              cache = cur;
              write(cur);
            }
            return { ok: false, conflict: true, msg: r && r.error || "\u540D\u5F55\u5DF2\u88AB\u4ED6\u4EBA\u66F4\u65B0\uFF0C\u8BF7\u91CD\u8BD5" };
          }
          return { ok: false, msg: r && r.error || "\u64CD\u4F5C\u672A\u751F\u6548\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5" };
        }, function(e) {
          return { ok: false, msg: e && e.unauth ? "\u767B\u5F55\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55" : "\u7F51\u7EDC\u5F02\u5E38\uFF0C\u64CD\u4F5C\u672A\u751F\u6548" };
        });
      }
      function supplierSync() {
        return api("GET", "/api/supplier/sync").then(function(r) {
          if (!r || !r.ok) return { ok: false, msg: r && r.error || "\u67E5\u8BE2\u5931\u8D25" };
          return { ok: true, configured: !!r.configured, repo: r.repo, path: r.path, last: r.last || [] };
        }, function() {
          return { ok: false, msg: "\u7F51\u7EDC\u5F02\u5E38\uFF0C\u65E0\u6CD5\u67E5\u8BE2\u4ED3\u5E93\u540C\u6B65\u72B6\u6001" };
        });
      }
      function supplierSyncRetry() {
        return api("POST", "/api/supplier/sync/retry", {}).then(function(r) {
          if (r && r.ok) return { ok: true, msg: r.sync && r.sync.msg || "\u5DF2\u91CD\u8BD5", sync: r.sync };
          return { ok: false, msg: r && r.error || "\u91CD\u8BD5\u5931\u8D25" };
        }, function() {
          return { ok: false, msg: "\u7F51\u7EDC\u5F02\u5E38\uFF0C\u91CD\u8BD5\u5931\u8D25" };
        });
      }
      function addSupplier(o) {
        var name = (o.name || "").trim();
        if (!name) return Promise.resolve({ ok: false, msg: "\u8BF7\u586B\u5199\u4F9B\u5E94\u5546\u540D\u79F0" });
        return supplierOp("add", "", {
          name,
          short: (o.short || name).slice(0, 4),
          cat: o.cat || "other",
          catName: seed.CAT_NAME[o.cat || "other"] || "\u5176\u4ED6\u5916\u534F",
          contact: o.contact || "",
          phone: o.phone || "",
          email: (o.email || "").trim(),
          addr: (o.addr || "").trim(),
          lead: Number(o.lead) || 0,
          on: true
        });
      }
      function toggleSupplier(id, pwd) {
        var hit = null;
        state().sups.forEach(function(x) {
          if (x.id === id) hit = x;
        });
        if (!hit) return Promise.resolve({ ok: false, msg: "\u4F9B\u5E94\u5546\u4E0D\u5B58\u5728\u6216\u5DF2\u88AB\u4ED6\u4EBA\u5220\u9664" });
        return supplierOp("edit", id, { on: !hit.on }, pwd);
      }
      function agOf(no) {
        var s = state();
        if (!s.ag) s.ag = {};
        if (!s.ag[no]) s.ag[no] = {};
        return s.ag[no];
      }
      function agValue(no, target) {
        var a = agOf(no)[target];
        return a && a.mode === "out" ? a.sup : "";
      }
      function setAssign(no, target, mode, supId) {
        var no1 = deny("assign");
        if (no1) return no1;
        var s = state();
        var m = findByNo(no);
        if (!m) return { ok: false, msg: "\u6A21\u53F7\u4E0D\u5B58\u5728" };
        var keys = [];
        var label = "";
        if (target === "base") {
          keys = seed.BASE_NODES.map(function(n) {
            return k(no, n.code);
          });
          label = "\u6A21\u80DA";
        } else if (target === "hr") {
          keys = seed.HR_NODES.map(function(n) {
            return k(no, n.code);
          });
          label = "\u70ED\u6D41\u9053";
        } else if (target.indexOf("part:") === 0) {
          var pn = target.slice(5);
          keys = seed.PROC.map(function(pr) {
            return k(no, "P:" + pn + ":" + pr.code);
          });
          label = pn;
        } else if (target.indexOf("proc:") === 0) {
          var q = target.slice(5).split(":");
          keys = [k(no, "P:" + q[0] + ":" + q[1])];
          label = q[0] + " \xB7 " + (seed.PROC_MAP[q[1]] ? seed.PROC_MAP[q[1]].name : q[1]);
        }
        if (target === "base" || target === "hr") mode = "out";
        var sup = mode === "out" ? supById(supId) : null;
        if (mode === "out" && !sup) return { ok: false, msg: "\u8BF7\u9009\u62E9\u4F9B\u5E94\u5546" };
        keys.forEach(function(key) {
          var t = s.t[key];
          if (!t) return;
          t.mode = mode;
          t.sup = mode === "out" ? sup.name : "";
          t.v = t.v + 1;
          t.by = s.user;
          t.at = u.now();
        });
        agOf(no)[target] = { mode, sup: mode === "out" ? supId : "" };
        pushLog(s, label + " \u627F\u63A5\u65B9\u6539\u4E3A" + (mode === "out" ? "\u5916\u53D1 \xB7 " + sup.name : "\u672C\u5382\u81EA\u52A0\u5DE5"));
        commit(s);
        return { ok: true, mode, sup: mode === "out" ? sup.name : "" };
      }
      function assignOf(no) {
        var mold = findByNo(no);
        if (!mold) return null;
        var base = baseOf(mold);
        var hr = hrOf(mold);
        var items = [];
        var bo = supOptions(["base"], false);
        items.push({
          target: "base",
          kind: "base",
          name: "\u6A21\u80DA",
          sub: mold.base + " \xB7 \u6574\u4F53\u5916\u53D1",
          mode: "out",
          modeText: "\u6574\u4F53\u5916\u53D1",
          supId: base.supId,
          sup: base.sup,
          optNames: bo.names,
          optIds: bo.ids,
          pickIdx: Math.max(0, bo.ids.indexOf(base.supId)),
          pickTxt: base.sup,
          supTxt: base.sup,
          pct: base.pct,
          stText: base.stText,
          stCls: base.stText === "\u5DF2\u9A8C\u6536" ? "st-done" : base.stText === "\u5728\u9014" ? "st-run" : "st-wait",
          cats: ["base"]
        });
        if (hr) {
          var ho = supOptions(["hr"], false);
          items.push({
            target: "hr",
            kind: "hr",
            name: "\u70ED\u6D41\u9053",
            sub: hr.spec + " \xB7 \u6574\u4F53\u5916\u53D1",
            mode: "out",
            modeText: "\u6574\u4F53\u5916\u53D1",
            supId: hr.supId,
            sup: hr.sup,
            optNames: ho.names,
            optIds: ho.ids,
            pickIdx: Math.max(0, ho.ids.indexOf(hr.supId)),
            pickTxt: hr.sup,
            supTxt: hr.sup,
            pct: hr.pct,
            stText: hr.stText,
            stCls: hr.stText === "\u5DF2\u9A8C\u6536" ? "st-done" : hr.stText === "\u5728\u9014" ? "st-run" : "st-wait",
            cats: ["hr"]
          });
        }
        partsOf(mold).forEach(function(p) {
          var procs = p.procs.map(function(x) {
            var opts = supOptions(seed.PROC_SUP_CAT[x.code] || ["cnc", "other"], true);
            var idx = 0;
            if (x.mode === "out") {
              var hit = opts.ids.indexOf(supIdByName(x.supFull));
              idx = hit >= 0 ? hit : 0;
            }
            return {
              code: x.code,
              name: x.name,
              key: x.key,
              mode: x.mode,
              modeText: x.modeText,
              supFull: x.supFull,
              stText: x.stText,
              stCls: x.stCls,
              optNames: opts.names,
              optIds: opts.ids,
              pickIdx: idx,
              pickTxt: x.mode === "out" ? x.supFull || opts.names[idx] || "" : "\u672C\u5382"
            };
          });
          var partOpts = supOptions(["cnc", "mold", "wire", "heat", "etch", "other"], true);
          var partIdx = 0;
          if (p.mode === "out") {
            var ph = partOpts.ids.indexOf(supIdByName(p.supOut || p.sup));
            partIdx = ph >= 0 ? ph : 0;
          }
          items.push({
            target: "part:" + p.name,
            kind: "part",
            manual: !!p.manual,
            name: p.name,
            sub: p.keyPart ? "\u5173\u952E\u4EF6 \xB7 " + p.procs.length + " \u9053\u5DE5\u5E8F" : p.procs.length + " \u9053\u5DE5\u5E8F",
            mode: p.mode,
            modeText: p.modeText,
            sup: p.mode === "out" ? p.supOut || p.sup : p.mode === "mix" ? "\u672C\u5382 + \u5916\u53D1" : "\u672C\u5382\u81EA\u52A0\u5DE5",
            supTxt: p.mode === "out" ? p.supOut || p.sup : p.mode === "mix" ? "\u672C\u5382 + \u5916\u53D1" : "\u672C\u5382\u81EA\u52A0\u5DE5",
            supId: p.mode === "out" ? supIdByName(p.supOut || p.sup) : "",
            pct: p.pct,
            stText: p.pct >= 100 ? "\u5DF2\u5B8C\u5DE5" : p.blk ? "\u963B\u585E" : "\u5728\u5236",
            stCls: p.blk ? "st-blk" : p.pct >= 100 ? "st-done" : "st-run",
            cats: ["cnc", "mold", "wire", "heat", "etch", "other"],
            optNames: partOpts.names,
            optIds: partOpts.ids,
            pickIdx: partIdx,
            pickTxt: p.mode === "out" ? p.supOut || p.sup : p.mode === "mix" ? "\u9010\u9053\u6307\u5B9A \u203A" : "\u672C\u5382\u81EA\u52A0\u5DE5",
            procs
          });
        });
        var outs = 0, owns = 0;
        items.forEach(function(it) {
          if (it.mode === "out") outs++;
          else owns++;
        });
        return {
          no,
          part: mold.part,
          prod: mold.prod,
          items,
          outs,
          owns,
          base,
          hr
        };
      }
      function assignOptions(target) {
        if (target === "base") return supOptions(["base"], false);
        if (target === "hr") return supOptions(["hr"], false);
        if (target.indexOf("part:") === 0) {
          return supOptions(["cnc", "mold", "wire", "heat", "etch", "other"], true);
        }
        var code = target.split(":")[2];
        return supOptions(seed.PROC_SUP_CAT[code] || ["cnc", "other"], true);
      }
      function taskInfo(key) {
        var t = taskOf(key);
        return { st: t.st, stText: ST_TEXT[t.st], flow: !!t.flow, doneAt: t.doneAt || "" };
      }
      function supIdByName(name) {
        if (!name) return "";
        var hit = "";
        supList().forEach(function(s) {
          if (s.name === name) hit = s.id;
        });
        return hit;
      }
      function createMold(def) {
        var no1 = deny("create");
        if (no1) return no1;
        var s = state();
        var no = String(def.no || "").trim().toUpperCase();
        if (!/^[A-Z0-9\-]{4,20}$/.test(no)) return { ok: false, msg: "\u6A21\u53F7\u9700 4-20 \u4F4D\u5B57\u6BCD\u6570\u5B57\uFF0C\u5982 SP26143" };
        if (findByNo(no)) return { ok: false, msg: "\u6A21\u53F7 " + no + " \u5DF2\u5B58\u5728" };
        var part = (def.part || "").trim();
        var prod = (def.prod || "").trim();
        if (!part) return { ok: false, msg: "\u8BF7\u586B\u5199\u90E8\u4EF6\u540D\u79F0" };
        if (!prod) return { ok: false, msg: "\u8BF7\u586B\u5199\u4EA7\u54C1\u7F16\u53F7" };
        var mold = {
          no,
          part,
          prod,
          mat: def.mat || "ABS",
          cav: def.cav || "1\xD74",
          tpl: def.tpl || "A",
          start: def.start || u.today(),
          base: def.base || "3035",
          hr: !!def.hr,
          note: def.note || "",
          designOut: !!def.designOut
        };
        if (!s.molds) s.molds = [];
        s.molds.push(mold);
        if (!s.moldParts) s.moldParts = {};
        s.moldParts[no] = [{ id: pid(no, 0), name: "\u6A21\u4EC1", mode: "own", keyPart: true }];
        initTasks(s.t, mold, true);
        if (!s.docs) s.docs = {};
        s.docs[no] = {
          designDone: false,
          designOut: !!def.designOut,
          designSup: def.designOut ? def.designSup || "sp-mold" : "",
          designBy: "",
          designAt: "",
          t0: def.t0 || "",
          createdBy: personName(s.user),
          createdAt: u.now()
        };
        agOf(no).base = { mode: "out", sup: mold.tpl === "B" ? "sp-mold" : "sp-base" };
        if (mold.hr) agOf(no).hr = { mode: "out", sup: "sp-hr" };
        pushLog(s, "\u65B0\u5EFA\u6A21\u53F7 " + no + " \xB7 " + part + "\uFF08" + prod + " \xB7 " + mold.cav + "\uFF09", no, "");
        commit(s);
        return { ok: true, no };
      }
      function updateMold(no, patch) {
        var no1 = deny("editInfo");
        if (no1) return no1;
        var s = state();
        var cur = findByNo(no);
        if (!cur) return { ok: false, msg: "\u6A21\u53F7\u4E0D\u5B58\u5728" };
        var allow = ["part", "prod", "mat", "cav", "base", "start", "hr", "note", "tpl"];
        var clean = {};
        allow.forEach(function(f) {
          if (patch[f] !== void 0) clean[f] = patch[f];
        });
        var isSeed = false;
        seed.MOLDS.forEach(function(x) {
          if (x.no === no) isSeed = true;
        });
        if (isSeed) {
          if (!s.moldOv) s.moldOv = {};
          s.moldOv[no] = merge(s.moldOv[no] || {}, clean);
        } else {
          s.molds.forEach(function(x) {
            if (x.no === no) merge(x, clean);
          });
        }
        var next = findByNo(no);
        ensureTasks(s.t, next);
        if (clean.hr === false && !next.hr) {
          seed.HR_NODES.forEach(function(n) {
            delete s.t[k(no, n.code)];
          });
          if (s.ag[no]) s.ag[no].hr = null;
        }
        if (s.docs[no] && patch.t0 !== void 0) s.docs[no].t0 = patch.t0;
        pushLog(s, "\u66F4\u65B0\u6863\u6848 \xB7 " + Object.keys(clean).length + " \u4E2A\u5B57\u6BB5", no, "");
        commit(s);
        return { ok: true };
      }
      function moldGuard(no, pwd) {
        if (!authUser || !authUser.uid) return "\u672A\u8BC6\u522B\u5230\u64CD\u4F5C\u4EBA\uFF0C\u8BF7\u8FD4\u56DE\u9996\u9875\u91CD\u65B0\u9009\u62E9\u8EAB\u4EFD\u5E76\u767B\u5F55";
        if (!perm.allows(authUser.uid, "delMold")) return "\u5F53\u524D\u5C97\u4F4D\u65E0\u6743\u5220\u9664\u6A21\u53F7\uFF08\u4EC5\u4E3B\u7BA1 / \u8BBE\u8BA1\u4EBA\u5458 \u53EF\u64CD\u4F5C\uFF09";
        if (!String(no || "").trim()) return "\u7F3A\u5C11\u6A21\u53F7";
        if (!pwd) return "\u8BF7\u8F93\u5165\u4F60\u672C\u4EBA\u7684\u767B\u5F55\u5BC6\u7801";
        return null;
      }
      function delMold(no, pwd) {
        no = String(no || "").trim().toUpperCase();
        var bad = moldGuard(no, pwd);
        if (bad) return Promise.resolve({ ok: false, msg: bad });
        return api("POST", "/api/mold/del", { no, pwd, row_ver: baseline.row_ver }).then(function(r) {
          if (r && r.ok) {
            baseline.row_ver = r.row_ver;
            baseline.has = true;
            var s = state();
            if (r.moldDel) s.moldDel = r.moldDel;
            if (Array.isArray(r.molds)) s.molds = r.molds;
            if (r.moldParts) s.moldParts = r.moldParts;
            if (Array.isArray(r.logs)) s.logs = r.logs;
            cache = s;
            write(s);
            return { ok: true, msg: r.msg || "\u5DF2\u5220\u9664\u6A21\u53F7 " + no };
          }
          if (r && r.conflict && r.current) {
            baseline.row_ver = r.current.row_ver;
            baseline.has = true;
            if (r.current.data) {
              var cur = state();
              mergeInto(cur, r.current.data);
              if (authUser && authUser.uid) cur.user = authUser.uid;
              cache = cur;
              write(cur);
            }
            return { ok: false, conflict: true, msg: r && r.error || "\u6570\u636E\u5DF2\u88AB\u4ED6\u4EBA\u66F4\u65B0\uFF0C\u8BF7\u91CD\u8BD5" };
          }
          return { ok: false, msg: r && r.error || "\u5220\u9664\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5" };
        }, function(e) {
          return { ok: false, msg: e && e.unauth ? "\u767B\u5F55\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55" : "\u7F51\u7EDC\u5F02\u5E38\uFF0C\u5220\u9664\u672A\u751F\u6548" };
        });
      }
      function merge(a, b) {
        Object.keys(b).forEach(function(key) {
          a[key] = b[key];
        });
        return a;
      }
      function moldDoc(no) {
        var d = (state().docs || {})[no];
        return d || { designDone: false, designOut: false, designSup: "", designBy: "", designAt: "", t0: "" };
      }
      function setDesign(no, opt) {
        var no1 = deny("design");
        if (no1) return no1;
        var s = state();
        var m = findByNo(no);
        if (!m) return { ok: false, msg: "\u6A21\u53F7\u4E0D\u5B58\u5728" };
        if (!s.docs) s.docs = {};
        if (!s.docs[no]) s.docs[no] = { designDone: false, designOut: false, designSup: "" };
        var d = s.docs[no];
        var who = personName(s.user);
        if (opt.done !== void 0) {
          d.designDone = !!opt.done;
          seed.DESIGN.forEach(function(n) {
            var t = s.t[k(no, n.code)];
            if (!t) return;
            t.st = opt.done ? "done" : "todo";
            t.v = t.v + 1;
            t.by = s.user;
            t.at = u.now();
            t.doneAt = opt.done ? u.now() : "";
            if (!opt.done) t.flow = false;
          });
          pushLog(s, opt.done ? "\u6574\u5957\u8BBE\u8BA1\u6807\u8BB0\u5B8C\u6210" : "\u6574\u5957\u8BBE\u8BA1\u64A4\u56DE\u4E3A\u672A\u5B8C\u6210", no, "");
        }
        if (opt.out !== void 0) {
          d.designOut = !!opt.out;
          d.designSup = opt.out ? opt.sup || d.designSup || "sp-mold" : "";
          pushLog(s, opt.out ? "\u8BBE\u8BA1\u6539\u4E3A\u5916\u53D1 \xB7 " + supName(d.designSup) : "\u8BBE\u8BA1\u6539\u4E3A\u672C\u5382\u81EA\u5236", no, "");
        }
        d.designBy = who;
        d.designAt = u.now();
        commit(s);
        return { ok: true, doc: d };
      }
      function designOf(no) {
        var mold = findByNo(no);
        if (!mold) return null;
        var doc = moldDoc(no);
        var stat = moldStat(mold);
        return {
          no,
          nodes: nodeList(no, seed.DESIGN, 0),
          pct: stat.design.pct,
          done: !!doc.designDone,
          out: !!doc.designOut,
          supId: doc.designSup || "",
          sup: doc.designSup ? supName(doc.designSup) : "",
          by: doc.designBy || "",
          at: doc.designAt || "",
          doneText: doc.designDone ? "\u6574\u5957\u8BBE\u8BA1\u5DF2\u786E\u8BA4\u5B8C\u6210" : "\u5C1A\u672A\u786E\u8BA4\u6574\u5957\u8BBE\u8BA1\u5B8C\u6210",
          outText: doc.designOut ? "\u5916\u53D1\u8BBE\u8BA1" : "\u672C\u5382\u8BBE\u8BA1"
        };
      }
      function assemblyOf(no) {
        var mold = findByNo(no);
        if (!mold) return null;
        var parts = partsOf(mold);
        var total = parts.length;
        var back = 0, asm = 0, flowN = 0;
        var rows = parts.map(function(p) {
          if (p.backDone) back++;
          if (p.asmDone) asm++;
          flowN += p.flowN;
          return {
            name: p.name,
            keyPart: p.keyPart,
            pct: p.pct,
            backDone: p.backDone,
            asmDone: p.asmDone,
            backTxt: p.backDone ? "\u5DF2\u56DE\u5382" : "\u672A\u56DE\u9F50",
            backCls: p.backDone ? "st-done" : "st-wait",
            asmTxt: p.asmDone ? "\u5DF2\u88C5\u914D" : "\u5F85\u88C5\u914D",
            asmCls: p.asmDone ? "st-done" : "st-wait",
            lastTxt: p.lastTxt === "\u2014" ? "\u672A\u8BB0\u5F55" : p.lastTxt,
            curName: p.cur ? p.cur.name : "\u5DF2\u5B8C\u5DE5",
            flowN: p.flowN,
            outTxt: p.supOut || (p.mode === "out" ? p.sup : "\u672C\u5382"),
            procs: p.procs.map(function(x) {
              return {
                code: x.code,
                name: x.name,
                stText: x.stText,
                stCls: x.stCls,
                dotCls: x.dotCls,
                modeText: x.modeText,
                supFull: x.supFull,
                doneTxt: x.doneTxt,
                flow: x.flow
              };
            })
          };
        });
        return {
          no,
          part: mold.part,
          rows,
          total,
          back,
          asm,
          flowN,
          allBack: total > 0 && back === total,
          allAsm: total > 0 && asm === total,
          backPct: total ? Math.round(back / total * 100) : 0,
          asmPct: total ? Math.round(asm / total * 100) : 0,
          backTxt: total > 0 && back === total ? "\u96F6\u4EF6\u5DF2\u5168\u90E8\u56DE\u5382" : "\u56DE\u5382 " + back + "/" + total,
          asmTxt: total > 0 && asm === total ? "\u5DF2\u5168\u90E8\u88C5\u914D\u5B8C\u6210" : "\u88C5\u914D " + asm + "/" + total
        };
      }
      function markFlow(key, on) {
        var no1 = deny("flow");
        if (no1) return no1;
        var s = state();
        var t = s.t[key];
        if (!t) return { ok: false, msg: "\u5DE5\u5E8F\u4E0D\u5B58\u5728" };
        if (t.st !== "done") return { ok: false, msg: "\u5148\u62A5\u5B8C\u5DE5\uFF0C\u518D\u6807\u6D41\u8F6C" };
        t.flow = on !== false;
        t.flowAt = t.flow ? u.now() : "";
        t.v = t.v + 1;
        t.by = s.user;
        t.at = u.now();
        pushLog(s, keyName(key) + (t.flow ? " \u5DF2\u6D41\u8F6C\u4E0B\u4E00\u9053\u5DE5\u5E8F" : " \u64A4\u9500\u6D41\u8F6C\u6807\u8BB0"), key.split("|")[0], "");
        commit(s);
        return { ok: true, flow: t.flow };
      }
      function canDo(act) {
        var p = PERM[act];
        if (!p) return { ok: true };
        var uid = state().user;
        if (perm.allows(uid, act)) return { ok: true };
        return { ok: false, text: p.text, ids: p.ids, label: p.label };
      }
      function myPerm() {
        var uid = state().user;
        var g = perm.groupOf(uid);
        var caps = perm.capsOf(uid);
        var sc = perm.scopeOf(uid);
        var all = allMolds().length;
        var seen = visibleStats().length;
        return {
          group: g,
          groupName: perm.groupName(g),
          role: meName(uid),
          can: caps.on,
          cannot: caps.off,
          scope: sc.label,
          scopeKey: sc.molds,
          total: all,
          seen,
          scopeTxt: sc.molds === "all" ? "\u5168\u90E8 " + all + " \u5957" : seen + " / " + all + " \u5957"
        };
      }
      function meName(id) {
        return seed.PEOPLE_MAP[id] ? seed.PEOPLE_MAP[id].name : "";
      }
      function personName(id) {
        return seed.PEOPLE_MAP[id] ? seed.PEOPLE_MAP[id].name : "\u7CFB\u7EDF";
      }
      function dt(s) {
        if (!s) return "";
        var day = u.md(s.slice(0, 10));
        var hm = s.slice(11);
        return hm ? day + " " + hm : day;
      }
      function pushLog(s, text, no, fromTo) {
        s.logs.unshift({
          id: logId(),
          no: no || "",
          name: text,
          from: "",
          to: fromTo || "",
          by: personName(s.user),
          byId: s.user,
          at: u.now()
        });
        if (s.logs.length > 300) s.logs = s.logs.slice(0, 300);
      }
      function nodeList(no, defs, shift, ownerName) {
        return defs.map(function(n) {
          var key = k(no, n.code);
          var t = taskOf(key);
          var plan = u.addDays(findByNo(no).start, n.off + shift);
          return {
            code: n.code,
            key,
            name: n.name,
            short: n.short || n.name,
            st: t.st,
            v: t.v,
            stText: ST_TEXT[t.st],
            stCls: ST_CLASS[t.st],
            dotCls: DOT_CLASS[t.st],
            planTxt: u.md(plan),
            over: t.st !== "done" && plan < u.today(),
            owner: ownerName || (seed.PEOPLE_MAP[n.owner] ? seed.PEOPLE_MAP[n.owner].name : "")
          };
        });
      }
      function baseOf(mold) {
        var stat = moldStat(mold);
        var shift = mold.tpl === "B" ? 4 : 0;
        var nodes = nodeList(mold.no, seed.BASE_NODES, shift);
        var eta = u.addDays(mold.start, 26 + shift);
        var arrived = taskOf(k(mold.no, "B3")).st === "done";
        var supId = agValue(mold.no, "base") || (mold.tpl === "B" ? "sp-mold" : "sp-base");
        var sup = supById(supId) || seed.SUPPLIERS.base;
        return {
          no: mold.no,
          part: mold.part,
          cav: mold.cav,
          spec: mold.base,
          supId,
          sup: sup.name,
          supShort: sup.short,
          contact: sup.contact || "",
          nodes,
          pct: stat.baseAgg.pct,
          st: stat.baseAgg.pct >= 100 ? "done" : stat.baseAgg.pct > 0 ? "run" : "wait",
          stText: stat.baseAgg.pct >= 100 ? "\u5DF2\u9A8C\u6536" : stat.baseAgg.pct > 0 ? "\u5728\u9014" : "\u5F85\u4E0B\u5355",
          eta,
          etaTxt: u.md(eta),
          overdue: !arrived && eta < u.today(),
          mode: "\u6574\u4F53\u5916\u53D1",
          insp: arrived ? "\u5408\u683C" : "\u672A\u9A8C\u6536"
        };
      }
      function hrOf(mold) {
        if (!mold.hr) return null;
        var stat = moldStat(mold);
        var shift = mold.tpl === "B" ? 4 : 0;
        var nodes = nodeList(mold.no, seed.HR_NODES, shift);
        var eta = u.addDays(mold.start, 26 + shift);
        var arrived = taskOf(k(mold.no, "H3")).st === "done";
        var supId = agValue(mold.no, "hr") || "sp-hr";
        var sup = supById(supId) || seed.SUPPLIERS.hr;
        return {
          no: mold.no,
          part: mold.part,
          cav: mold.cav,
          spec: "\u9488\u9600 8 \u70B9",
          supId,
          sup: sup.name,
          supShort: sup.short,
          contact: sup.contact || "",
          nodes,
          pct: stat.hrAgg.pct,
          st: stat.hrAgg.pct >= 100 ? "done" : stat.hrAgg.pct > 0 ? "run" : "wait",
          stText: stat.hrAgg.pct >= 100 ? "\u5DF2\u9A8C\u6536" : stat.hrAgg.pct > 0 ? "\u5728\u9014" : "\u5F85\u4E0B\u5355",
          eta,
          etaTxt: u.md(eta),
          overdue: !arrived && eta < u.today(),
          mode: "\u6574\u4F53\u5916\u53D1",
          insp: arrived ? "\u5408\u683C" : "\u672A\u9A8C\u6536"
        };
      }
      function partDetail(mold, p) {
        var shift = mold.tpl === "B" ? 4 : 0;
        var procs = seed.PROC.map(function(pr) {
          var key = k(mold.no, "P:" + p.name + ":" + pr.code);
          var t = taskOf(key);
          var plan = u.addDays(mold.start, 13 + p.off + pr.off + shift);
          return {
            code: pr.code,
            name: pr.name,
            short: pr.short,
            key,
            st: t.st,
            v: t.v,
            stText: ST_TEXT[t.st],
            stCls: ST_CLASS[t.st],
            dotCls: DOT_CLASS[t.st],
            mode: t.mode,
            modeText: t.mode === "out" ? "\u5916\u53D1" : "\u672C\u5382",
            sup: t.sup && t.sup !== (p.sup ? p.sup.name : "") ? t.sup : "",
            supFull: t.sup || "",
            planTxt: u.md(plan),
            // 钳工组长要的两件事：什么时候做完的、有没有流转到下一道
            doneAt: t.doneAt || "",
            doneTxt: dt(t.doneAt),
            doneDay: t.doneAt ? u.md(t.doneAt.slice(0, 10)) : "",
            flow: !!t.flow,
            flowTxt: t.flow ? "\u5DF2\u6D41\u8F6C" : "",
            over: t.st !== "done" && plan < u.today()
          };
        });
        var sum = 0, wsum = 0, done = 0, doing = 0, blk = 0, outN = 0, flowN = 0;
        var lastAt = "";
        procs.forEach(function(r) {
          var w = seed.PROC_MAP[r.code].w;
          wsum += w;
          sum += w * coef(r.st);
          if (r.st === "done") done++;
          if (r.st === "doing") doing++;
          if (r.st === "blk") blk++;
          if (r.mode === "out") outN++;
          if (r.flow) flowN++;
          if (r.doneAt && (!lastAt || r.doneAt > lastAt)) lastAt = r.doneAt;
        });
        var z7 = procs[procs.length - 1];
        var backDone = procs.slice(0, procs.length - 1).every(function(r) {
          return r.st === "done";
        });
        var supId = p.sup ? p.sup.id : "";
        var firstOut = procs.filter(function(r) {
          return r.mode === "out" && r.supFull;
        })[0];
        var mode = outN === procs.length ? "out" : outN === 0 ? "own" : "mix";
        return {
          id: p.id || "",
          name: p.name,
          key: p.key,
          manual: !!p.manual,
          mode,
          modeText: mode === "out" ? "\u5916\u53D1\u52A0\u5DE5" : mode === "own" ? "\u672C\u5382\u81EA\u52A0\u5DE5" : "\u672C\u5382 + \u5916\u53D1",
          keyPart: p.keyPart,
          sup: p.sup ? p.sup.name : "",
          procs,
          pct: wsum ? Math.round(sum / wsum * 100) : 0,
          done,
          doing,
          blk,
          cur: procs.filter(function(r) {
            return r.st !== "done";
          })[0] || null,
          outN,
          ownN: procs.length - outN,
          // 回厂 = 前 6 道全完；装配完成 = 第 7 道完
          backDone,
          asmDone: z7.st === "done",
          lastAt,
          lastTxt: dt(lastAt) || "\u2014",
          flowN,
          supId,
          supOut: firstOut ? firstOut.supFull : ""
        };
      }
      function moldPartsFor(m) {
        var s = state();
        var stored = s.moldParts && s.moldParts[m.no];
        var list = Array.isArray(stored) ? stored : legacyParts(m, s);
        return list.map(function(p, i) {
          var out = p.mode === "out";
          return {
            id: p.id || pid(m.no, i),
            name: p.name,
            key: m.no + "|" + p.name,
            idx: i,
            off: i * 2,
            mode: p.mode || "own",
            modeText: out ? "\u5916\u53D1\u52A0\u5DE5" : "\u672C\u5382\u81EA\u52A0\u5DE5",
            sup: out ? seed.SUPPLIERS.cnc : null,
            keyPart: !!p.keyPart,
            manual: true
          };
        });
      }
      function partsOf(mold) {
        return moldPartsFor(mold).map(function(p) {
          return partDetail(mold, p);
        });
      }
      function supply() {
        var bases = [];
        var hrs = [];
        var parts = [];
        visibleMolds().forEach(function(m) {
          bases.push(baseOf(m));
          var h = hrOf(m);
          if (h) hrs.push(h);
          partsOf(m).forEach(function(p) {
            parts.push({
              no: m.no,
              partName: p.name,
              prod: m.prod,
              mode: p.mode,
              modeText: p.modeText,
              keyPart: p.keyPart,
              sup: p.sup,
              pct: p.pct,
              done: p.done,
              total: p.procs.length,
              blk: p.blk,
              curName: p.cur ? p.cur.name : "\u2014",
              procs: p.procs,
              barCls: p.blk ? "bar-fill bar-blk" : p.pct >= 100 ? "bar-fill bar-ok" : "bar-fill"
            });
          });
        });
        var own = parts.filter(function(p) {
          return p.mode === "own";
        });
        var out = parts.filter(function(p) {
          return p.mode === "out";
        });
        function roll(arr) {
          if (!arr.length) return 0;
          return Math.round(arr.reduce(function(a, b) {
            return a + b.pct;
          }, 0) / arr.length);
        }
        return {
          base: bases,
          hr: hrs,
          parts,
          own,
          out,
          sum: {
            baseN: bases.length,
            baseRun: bases.filter(function(b) {
              return b.st !== "done";
            }).length,
            baseOver: bases.filter(function(b) {
              return b.overdue;
            }).length,
            basePct: roll(bases),
            hrN: hrs.length,
            hrRun: hrs.filter(function(b) {
              return b.st !== "done";
            }).length,
            hrOver: hrs.filter(function(b) {
              return b.overdue;
            }).length,
            hrPct: roll(hrs),
            partN: parts.length,
            ownN: own.length,
            outN: out.length,
            partPct: roll(parts),
            ownPct: roll(own),
            outPct: roll(out)
          }
        };
      }
      function procOverview() {
        var rows = seed.PROC.map(function(pr) {
          return { code: pr.code, name: pr.name, short: pr.short, w: pr.w, total: 0, done: 0, doing: 0, blk: 0, own: 0, out: 0, sum: 0 };
        });
        var idx = {};
        rows.forEach(function(r) {
          idx[r.code] = r;
        });
        visibleMolds().forEach(function(m) {
          moldPartsFor(m).forEach(function(p) {
            seed.PROC.forEach(function(pr) {
              var t = taskOf(k(m.no, "P:" + p.name + ":" + pr.code));
              var r = idx[pr.code];
              r.total++;
              r.sum += coef(t.st);
              if (t.st === "done") r.done++;
              if (t.st === "doing") r.doing++;
              if (t.st === "blk") r.blk++;
              if (t.mode === "out") r.out++;
              else r.own++;
            });
          });
        });
        return rows.map(function(r) {
          return {
            code: r.code,
            name: r.name,
            short: r.short,
            total: r.total,
            done: r.done,
            doing: r.doing,
            blk: r.blk,
            own: r.own,
            out: r.out,
            pct: r.total ? Math.round(r.sum / r.total * 100) : 0,
            cls: r.blk ? "pstep pstep-blk" : r.done === r.total ? "pstep pstep-done" : r.done + r.doing > 0 ? "pstep pstep-run" : "pstep",
            barPct: r.total ? Math.round(r.done / r.total * 100) : 0
          };
        });
      }
      function overview() {
        var molds = visibleStats();
        var sup = supply();
        var procs = procOverview();
        var stageRows = seed.STAGES.map(function(s, i) {
          var cnt = molds.filter(function(m) {
            return m.curStageCode === s.code;
          }).length;
          var doneCnt = molds.filter(function(m) {
            return m.stages[i].pct >= 100;
          }).length;
          return {
            code: s.code,
            name: s.name,
            role: s.role,
            hint: s.hint,
            num: i + 1,
            count: cnt,
            pct: molds.length ? Math.round(doneCnt / molds.length * 100) : 0
          };
        });
        var roleDefs = [
          { id: "tang", name: "\u5510\u660E\u59DA", role: "\u6A21\u5177\u4E3B\u7BA1", scope: "\u5EFA\u53F7 \xB7 \u52A0\u5DE5\u8FDB\u5EA6 \xB7 \u6807\u6CE8\u627F\u63A5\u65B9", color: "#1B5FBE", initial: "\u5510" },
          { id: "zhang", name: "\u5F20\u798F\u8F89", role: "\u8BBE\u8BA1\u7EC4\u957F", scope: "\u8BBE\u8BA1\u786E\u8BA4 \xB7 \u52A0\u5DE5\u8FDB\u5EA6 \xB7 \u627F\u63A5\u65B9", color: "#6E56CF", initial: "\u5F20" },
          { id: "zhangys", name: "\u5F20\u7389\u8BD7", role: "\u6587\u5458", scope: "\u5F55\u5165\u96F6\u4EF6 \xB7 \u8BB0\u5F55\u52A0\u5DE5\u5546 \xB7 \u6863\u6848", color: "#2C7F9E", initial: "\u5F20" },
          { id: "zhou", name: "\u5468\u5947", role: "\u94B3\u5DE5\u7EC4\u957F", scope: "\u96F6\u4EF6\u52A0\u5DE5\u6B65\u9AA4 \xB7 \u6D41\u8F6C \xB7 \u9F50\u5957", color: "#C0562A", initial: "\u5468" }
        ];
        var roles = roleDefs.map(function(r) {
          var nodes = myNodes(r.id, true);
          return {
            id: r.id,
            name: r.name,
            role: r.role,
            scope: r.scope,
            color: r.color,
            initial: r.initial,
            todo: nodes.length,
            over: nodes.filter(function(n) {
              return n.over;
            }).length,
            first: nodes[0] || null
          };
        });
        return {
          molds,
          running: molds.filter(function(m) {
            return m.st === "run";
          }).length,
          doneCount: molds.filter(function(m) {
            return m.st === "done";
          }).length,
          blkCount: molds.filter(function(m) {
            return m.blk > 0;
          }).length,
          over: molds.reduce(function(a, b) {
            return a + b.over;
          }, 0),
          avg: molds.length ? Math.round(molds.reduce(function(a, b) {
            return a + b.pct;
          }, 0) / molds.length) : 0,
          stages: stageRows,
          roles,
          supply: sup,
          procs
        };
      }
      function getMold(no) {
        var mold = findByNo(no);
        if (!mold) return null;
        var stat = moldStat(mold);
        var s = state();
        return {
          mold,
          stat,
          doc: moldDoc(no),
          base: baseOf(mold),
          hr: hrOf(mold),
          parts: partsOf(mold),
          asm: assemblyOf(no),
          assign: assignOf(no),
          rev: s.rev[no] || 0,
          revs: s.revs.filter(function(r) {
            return r.no === no;
          }),
          logs: logs(no, 10)
        };
      }
      function updateTask(key, next, opts) {
        var no1 = deny(key.indexOf("|P:") >= 0 ? "step" : "progress");
        if (no1) return no1;
        opts = opts || {};
        var s = state();
        var clientId = opts.clientId || "c" + Date.now() + Math.floor(Math.random() * 1e3);
        if (s.reqs.indexOf(clientId) >= 0) {
          return { ok: true, dup: true, clientId };
        }
        var cur = s.t[key] || { st: "todo", v: 0, by: "", at: "", mode: "own", sup: "" };
        if (typeof opts.version === "number" && opts.version !== cur.v) {
          return {
            ok: false,
            conflict: {
              by: seed.PEOPLE_MAP[cur.by] ? seed.PEOPLE_MAP[cur.by].name : "\u4ED6\u4EBA",
              at: cur.at || "\u521A\u521A",
              to: ST_TEXT[cur.st]
            }
          };
        }
        var st = next || NEXT[cur.st] || "doing";
        s.t[key] = {
          st,
          v: cur.v + 1,
          by: s.user,
          at: u.now(),
          mode: cur.mode,
          sup: cur.sup,
          // 完工时间单独记，钳工组长要回答"这件什么时候做完的"
          doneAt: st === "done" ? u.now() : "",
          flow: st === "done" ? !!cur.flow : false,
          flowAt: st === "done" ? cur.flowAt || "" : ""
        };
        addLog(s, key, cur.st, st);
        s.reqs.push(clientId);
        if (s.reqs.length > 200) s.reqs = s.reqs.slice(-200);
        commit(s);
        return { ok: true, st, clientId };
      }
      function partGuard(op, pwd) {
        if (!authUser || !authUser.uid) return "\u672A\u8BC6\u522B\u5230\u64CD\u4F5C\u4EBA\uFF0C\u8BF7\u8FD4\u56DE\u9996\u9875\u91CD\u65B0\u9009\u62E9\u8EAB\u4EFD\u5E76\u767B\u5F55";
        if (op !== "add" && !pwd) return "\u8BF7\u8F93\u5165\u4F60\u672C\u4EBA\u7684\u767B\u5F55\u5BC6\u7801";
        return null;
      }
      function partOp(op, no, id, patch, pwd) {
        no = String(no || "").trim().toUpperCase();
        var bad = partGuard(op, pwd);
        if (bad) return Promise.resolve({ ok: false, msg: bad });
        var body = { op, no, row_ver: baseline.row_ver };
        if (id) body.id = id;
        if (patch) {
          if (patch.name !== void 0) body.name = patch.name;
          if (patch.mode !== void 0) body.mode = patch.mode;
          if (patch.keyPart !== void 0) body.keyPart = !!patch.keyPart;
        }
        if (pwd) body.pwd = pwd;
        return api("POST", "/api/part/op", body).then(function(r) {
          if (r && r.ok) {
            baseline.row_ver = r.row_ver;
            baseline.has = true;
            var s = state();
            var before = null;
            if (op !== "add") {
              var old = s.moldParts && s.moldParts[no] || [];
              old.forEach(function(p) {
                if (p.id === id) before = p;
              });
            }
            if (r.moldParts) s.moldParts = r.moldParts;
            if (Array.isArray(r.logs)) s.logs = r.logs;
            if (op === "ren" && before && before.name !== body.name) {
              migratePartKeys(s, no, before.name, body.name);
            } else if (op === "del" && before) {
              dropPartKeys(s, no, before.name);
            }
            var m = findByNo(no);
            if (m) ensureTasks(s.t, m);
            cache = s;
            write(s);
            return { ok: true, msg: r.msg || "\u5DF2\u4FDD\u5B58" };
          }
          if (r && r.conflict && r.current) {
            baseline.row_ver = r.current.row_ver;
            baseline.has = true;
            if (r.current.data) {
              var cur = state();
              mergeInto(cur, r.current.data);
              if (authUser && authUser.uid) cur.user = authUser.uid;
              cache = cur;
              write(cur);
            }
            return { ok: false, conflict: true, msg: r && r.error || "\u96F6\u4EF6\u6E05\u5355\u5DF2\u88AB\u4ED6\u4EBA\u66F4\u65B0\uFF0C\u8BF7\u91CD\u8BD5" };
          }
          return { ok: false, msg: r && r.error || "\u64CD\u4F5C\u672A\u751F\u6548\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5" };
        }, function(e) {
          return { ok: false, msg: e && e.unauth ? "\u767B\u5F55\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55" : "\u7F51\u7EDC\u5F02\u5E38\uFF0C\u64CD\u4F5C\u672A\u751F\u6548" };
        });
      }
      function migratePartKeys(s, no, oldName, newName) {
        if (!s.t || !oldName || !newName || oldName === newName) return;
        var from = no + "|P:" + oldName + ":";
        var to = no + "|P:" + newName + ":";
        Object.keys(s.t).forEach(function(key) {
          if (key.indexOf(from) !== 0) return;
          s.t[to + key.slice(from.length)] = s.t[key];
          delete s.t[key];
        });
      }
      function dropPartKeys(s, no, name) {
        if (!s.t || !name) return;
        var from = no + "|P:" + name + ":";
        Object.keys(s.t).forEach(function(key) {
          if (key.indexOf(from) === 0) delete s.t[key];
        });
      }
      function addPart(no, name, opt) {
        opt = opt || {};
        var nm = String(name || "").trim();
        if (!nm) return Promise.resolve({ ok: false, msg: "\u8BF7\u586B\u5199\u96F6\u4EF6\u540D\u79F0" });
        if (nm.length > 10) return Promise.resolve({ ok: false, msg: "\u96F6\u4EF6\u540D\u79F0\u8BF7\u63A7\u5236\u5728 10 \u4E2A\u5B57\u5185" });
        return partOp("add", no, "", { name: nm, mode: opt.mode === "out" ? "out" : "own", keyPart: !!opt.keyPart }, "");
      }
      function renamePart(no, id, patch, pwd) {
        var nm = String(patch && patch.name || "").trim();
        if (!nm) return Promise.resolve({ ok: false, msg: "\u8BF7\u586B\u5199\u96F6\u4EF6\u540D\u79F0" });
        if (nm.length > 10) return Promise.resolve({ ok: false, msg: "\u96F6\u4EF6\u540D\u79F0\u8BF7\u63A7\u5236\u5728 10 \u4E2A\u5B57\u5185" });
        var p = { name: nm };
        if (patch && patch.mode !== void 0) p.mode = patch.mode;
        if (patch && patch.keyPart !== void 0) p.keyPart = patch.keyPart;
        return partOp("ren", no, id, p, pwd);
      }
      function removePart(no, id, pwd) {
        return partOp("del", no, id, null, pwd);
      }
      function setProcMode(key, mode, sup) {
        var no1 = deny("mode");
        if (no1) return no1;
        var s = state();
        var cur = s.t[key];
        if (!cur) return { ok: false, msg: "\u5DE5\u5E8F\u4E0D\u5B58\u5728" };
        var supName2 = "";
        if (mode === "out") {
          var hit = sup && sup.indexOf("sp-") === 0 ? supById(sup) : null;
          supName2 = hit ? hit.name : sup || seed.SUPPLIERS.cnc.name;
        }
        cur.mode = mode;
        cur.sup = supName2;
        cur.v = cur.v + 1;
        cur.by = s.user;
        cur.at = u.now();
        addLogRaw(s, key, keyName(key) + " \u627F\u63A5\u65B9\u6539\u4E3A" + (mode === "out" ? "\u5916\u53D1 \xB7 " + supName2 : "\u672C\u5382"));
        commit(s);
        return { ok: true, mode, sup: cur.sup };
      }
      function keyName(key) {
        var seg = key.split("|");
        var no = seg[0];
        var id = seg[1] || "";
        var i;
        if (id === "G1") return "\u5F00\u5DE5\u786E\u8BA4";
        if (id === "G3") return "\u62A5\u4EF7\u5B9A\u5916\u53D1";
        for (i = 0; i < seed.DESIGN.length; i++) if (seed.DESIGN[i].code === id) return seed.DESIGN[i].name;
        for (i = 0; i < seed.BASE_NODES.length; i++) if (seed.BASE_NODES[i].code === id) return "\u6A21\u80DA \xB7 " + seed.BASE_NODES[i].name;
        for (i = 0; i < seed.HR_NODES.length; i++) if (seed.HR_NODES[i].code === id) return "\u70ED\u6D41\u9053 \xB7 " + seed.HR_NODES[i].name;
        for (i = 0; i < seed.TRIAL_NODES.length; i++) if (seed.TRIAL_NODES[i].code === id) return seed.TRIAL_NODES[i].name;
        if (id.indexOf("P:") === 0) {
          var q = id.split(":");
          var pr = seed.PROC_MAP[q[2]];
          return q[1] + " \xB7 " + (pr ? pr.name : q[2]);
        }
        return no;
      }
      function logId() {
        return "lg" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
      }
      function addLogRaw(s, key, text) {
        s.logs.unshift({
          id: logId(),
          no: key.split("|")[0],
          name: text,
          from: "",
          to: "",
          by: seed.PEOPLE_MAP[s.user] ? seed.PEOPLE_MAP[s.user].name : "\u7CFB\u7EDF",
          byId: s.user,
          at: u.now()
        });
        if (s.logs.length > 300) s.logs = s.logs.slice(0, 300);
      }
      function addLog(s, key, from, to) {
        s.logs.unshift({
          id: logId(),
          no: key.split("|")[0],
          name: keyName(key),
          from: ST_TEXT[from] || from,
          to: ST_TEXT[to] || to,
          by: seed.PEOPLE_MAP[s.user] ? seed.PEOPLE_MAP[s.user].name : "\u7CFB\u7EDF",
          byId: s.user,
          at: u.now()
        });
        if (s.logs.length > 300) s.logs = s.logs.slice(0, 300);
      }
      function logs(no, limit) {
        var s = state();
        var arr = no ? s.logs.filter(function(l) {
          return l.no === no;
        }) : s.logs;
        return arr.slice(0, limit || 20);
      }
      function allLogs(limit) {
        return state().logs.slice(0, limit || 20);
      }
      function simulateConcurrentEdit(key) {
        var s = state();
        var cur = s.t[key] || { st: "todo", v: 0, by: "", at: "", mode: "own", sup: "" };
        s.t[key] = { st: cur.st, v: cur.v + 1, by: "zhou", at: u.now(), mode: cur.mode, sup: cur.sup };
        commit(s);
        return s.t[key];
      }
      function members() {
        var s = state();
        var out = seed.PEOPLE.map(function(p) {
          return {
            id: p.id,
            name: p.name,
            role: p.role,
            color: p.color,
            duty: p.duty || "",
            group: perm.groupOf(p.id),
            groupName: perm.groupName(perm.groupOf(p.id)),
            builtin: true
          };
        });
        (s.extra || []).forEach(function(p) {
          var g = p.group || perm.groupOf(p.id);
          out.push({
            id: p.id,
            name: p.name,
            role: p.role || perm.groupName(g),
            color: p.color || "#4A6FA5",
            duty: p.duty || "",
            group: g,
            groupName: perm.groupName(g),
            builtin: false
          });
        });
        if (authUser && authUser.uid) {
          var hit = null;
          out.forEach(function(x) {
            if (x.id === authUser.uid) hit = x;
          });
          if (hit) {
            hit.group = authUser.grp || hit.group;
            hit.groupName = perm.groupName(hit.group);
            hit.name = authUser.name || hit.name;
          } else {
            out.push({
              id: authUser.uid,
              name: authUser.name || authUser.uid,
              role: perm.groupName(authUser.grp),
              color: "#4A6FA5",
              duty: "",
              group: authUser.grp,
              groupName: perm.groupName(authUser.grp),
              builtin: false
            });
          }
        }
        return out;
      }
      function quota() {
        var s = state();
        var max = parseInt(s.quota, 10) || seed.QUOTA || 8;
        var used = members().length;
        return { used, max, left: Math.max(0, max - used) };
      }
      function setQuota(n) {
        n = parseInt(n, 10);
        if (!n || isNaN(n)) return { ok: false, msg: "\u8BF7\u8F93\u5165\u6570\u5B57" };
        if (n < 1 || n > 50) return { ok: false, msg: "\u540D\u989D\u9700\u5728 1~50 \u4EBA\u4E4B\u95F4" };
        var used = members().length;
        if (n < used) return { ok: false, msg: "\u540D\u989D\u4E0D\u80FD\u5C0F\u4E8E\u73B0\u6709 " + used + " \u4EBA" };
        var s = state();
        s.quota = n;
        commit(s);
        var q = quota();
        return { ok: true, msg: "\u540D\u989D\u5DF2\u6539\u4E3A " + q.max + " \u4EBA\uFF08\u5DF2\u7528 " + q.used + "\uFF09", quota: q };
      }
      function addMember(o) {
        o = o || {};
        var name = (o.name || "").replace(/\s+/g, "");
        if (name.length < 2) return Promise.resolve({ ok: false, msg: "\u59D3\u540D\u81F3\u5C11 2 \u4E2A\u5B57" });
        if (name.length > 8) return Promise.resolve({ ok: false, msg: "\u59D3\u540D\u6700\u591A 8 \u4E2A\u5B57" });
        var q = quota();
        if (q.used >= q.max) {
          return Promise.resolve({ ok: false, msg: "\u540D\u989D\u5DF2\u6EE1\uFF08" + q.used + "/" + q.max + "\uFF09\uFF0C\u8BF7\u5148\u8C03\u6574\u540D\u989D" });
        }
        var dup = members().filter(function(p) {
          return p.name === name;
        });
        if (dup.length) return Promise.resolve({ ok: false, msg: "\u5DF2\u6709\u540C\u540D\u6210\u5458\uFF1A" + name });
        var g = o.group || "fitter";
        if (!perm.GROUP_NAME[g] || g === "guest") return Promise.resolve({ ok: false, msg: "\u5C97\u4F4D\u7EC4\u65E0\u6548" });
        var pwd = String(o.pwd == null ? "" : o.pwd);
        if (pwd.length < 4 || pwd.length > 32) return Promise.resolve({ ok: false, msg: "\u8FDB\u5165\u5BC6\u7801\u9700 4-32 \u4F4D" });
        var id = "u" + (Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36));
        return createAccount({ uid: id, name, grp: g, pwd }).then(function(r) {
          if (!r || !r.ok) return { ok: false, msg: r.msg || "\u5EFA\u53F7\u5931\u8D25" };
          var s = state();
          s.extra = s.extra || [];
          s.extra.push({
            id,
            name,
            role: perm.groupName(g),
            color: o.color || "#4A6FA5",
            duty: o.duty || "",
            group: g
          });
          if (s.pwds && s.pwds[id]) delete s.pwds[id];
          perm.registerGroup(id, g);
          commit(s);
          return { ok: true, id, msg: "\u5DF2\u6DFB\u52A0 " + name + "\uFF08" + perm.groupName(g) + "\uFF09" };
        });
      }
      function removeMember(id) {
        var s = state();
        var extra = s.extra || [];
        var idx = -1;
        for (var i = 0; i < extra.length; i++) {
          if (extra[i].id === id) idx = i;
        }
        if (idx < 0) return Promise.resolve({ ok: false, msg: "\u5185\u7F6E\u6210\u5458\u4E0D\u53EF\u5220\u9664" });
        if (s.user === id) return Promise.resolve({ ok: false, msg: "\u4E0D\u80FD\u5220\u9664\u5F53\u524D\u767B\u5F55\u8EAB\u4EFD" });
        var name = extra[idx].name;
        return api("POST", "/api/accounts/off", { uid: id }).then(function(r) {
          if (!r || !r.ok) return { ok: false, msg: r && r.error || "\u505C\u7528\u8D26\u53F7\u5931\u8D25" };
          var s2 = state();
          var list = s2.extra || [];
          s2.extra = list.filter(function(x) {
            return x.id !== id;
          });
          perm.registerGroup(id, "guest");
          commit(s2);
          return { ok: true, msg: "\u5DF2\u79FB\u9664 " + name + "\uFF08\u8D26\u53F7\u5DF2\u505C\u7528\uFF09" };
        }).catch(function(e) {
          return { ok: false, msg: e && e.message || "\u79FB\u9664\u5931\u8D25" };
        });
      }
      function hasPwd() {
        return false;
      }
      function verifyPwd() {
        return { ok: false, msg: "\u5BC6\u7801\u6821\u9A8C\u5DF2\u8FC1\u79FB\u5230\u670D\u52A1\u7AEF\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55" };
      }
      function checkAuth() {
        return false;
      }
      function setPwd() {
        return { ok: false, msg: "\u5BC6\u7801\u7531\u670D\u52A1\u7AEF\u7BA1\u7406\uFF0C\u8BF7\u4F7F\u7528\u300C\u4FEE\u6539\u5BC6\u7801\u300D" };
      }
      function setUser(id) {
        var s = state();
        s.user = id;
        commit(s);
        return { ok: true };
      }
      function getUser() {
        var s = state();
        var list = members();
        var want = authUser && authUser.uid || s.user;
        var p = null;
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === want) p = list[i];
        }
        if (!p) p = list[0] || seed.PEOPLE[0];
        var g = perm.groupOf(p.id);
        return merge({ group: g, groupName: perm.groupName(g), scope: perm.scopeOf(p.id).label }, p);
      }
      function myNodes(personId, onlyTodo) {
        var out = [];
        allMolds().forEach(function(m) {
          var shift = m.tpl === "B" ? 4 : 0;
          function push(id, name, stageCode, stageName, plan) {
            var key = k(m.no, id);
            var t = taskOf(key);
            var s = t.st;
            if (onlyTodo && s === "done") return;
            out.push({
              no: m.no,
              part: m.part,
              prod: m.prod,
              key,
              name,
              stageCode,
              stageName,
              plan,
              planTxt: u.md(plan),
              st: s,
              v: t.v,
              stText: ST_TEXT[s],
              stCls: ST_CLASS[s],
              dotCls: DOT_CLASS[s],
              mode: t.mode,
              modeText: t.mode === "out" ? "\u5916\u53D1" : "\u672C\u5382",
              sup: t.sup,
              over: s !== "done" && plan < u.today(),
              due: s !== "done" && plan >= u.today() && u.diffDays(u.today(), plan) <= 7
            });
          }
          if (personId === "tang") {
            push("G1", "\u786E\u8BA4\u5F00\u5DE5 \xB7 \u5EFA\u6863", "S1", "\u5EFA\u6863\u5F00\u5DE5", m.start);
            seed.TRIAL_NODES.forEach(function(n) {
              if (n.owner !== "tang") return;
              push(n.code, n.name, "S6", "\u8BD5\u6A21\u4EA4\u4ED8", u.addDays(m.start, n.off));
            });
          }
          seed.DESIGN.forEach(function(n) {
            if (n.owner !== personId) return;
            push(n.code, n.name, "S2", "\u8BBE\u8BA1\u56FE\u7EB8", u.addDays(m.start, n.off));
          });
          if (personId === "zhangys") {
            push("G3", "\u91C7\u8D2D\u62A5\u4EF7 \xB7 \u786E\u8BA4\u5916\u53D1\u5DE5\u5E8F", "S3", "\u62A5\u4EF7\u5B9A\u5916\u53D1", u.addDays(m.start, 13));
          }
          seed.BASE_NODES.forEach(function(n) {
            if (n.owner !== personId) return;
            push(n.code, "\u6A21\u80DA \xB7 " + n.name, "S4", "\u52A0\u5DE5\u6267\u884C", u.addDays(m.start, n.off + shift));
          });
          if (m.hr) {
            seed.HR_NODES.forEach(function(n) {
              if (n.owner !== personId) return;
              push(n.code, "\u70ED\u6D41\u9053 \xB7 " + n.name, "S4", "\u52A0\u5DE5\u6267\u884C", u.addDays(m.start, n.off + shift));
            });
          }
          moldPartsFor(m).forEach(function(p) {
            seed.PROC.forEach(function(pr) {
              var key = k(m.no, "P:" + p.name + ":" + pr.code);
              var t = taskOf(key);
              var owner = t.mode === "out" ? "luo" : pr.owner;
              if (owner !== personId) return;
              var stageCode = pr.code === "Z7" ? "S5" : "S4";
              var stageName = pr.code === "Z7" ? "\u94B3\u5DE5\u88C5\u914D" : "\u52A0\u5DE5\u6267\u884C";
              push(
                "P:" + p.name + ":" + pr.code,
                p.name + " \xB7 " + pr.name,
                stageCode,
                stageName,
                u.addDays(m.start, 13 + p.off + pr.off + shift)
              );
            });
          });
        });
        out.sort(function(a, b) {
          return a.plan < b.plan ? -1 : 1;
        });
        return out;
      }
      function myStat(personId) {
        var all = myNodes(personId, false);
        var todo = 0, done = 0, over = 0, week = 0;
        var byStage = {};
        all.forEach(function(n) {
          if (n.st === "done") done++;
          else {
            todo++;
            if (n.over) over++;
            else if (n.due) week++;
          }
          var key = n.stageCode;
          if (!byStage[key]) byStage[key] = { code: key, name: n.stageName, total: 0, done: 0, pct: 0 };
          byStage[key].total++;
          if (n.st === "done") byStage[key].done++;
        });
        var order = ["S1", "S2", "S3", "S4", "S5", "S6"];
        var stages = [];
        order.forEach(function(c) {
          if (byStage[c]) {
            byStage[c].pct = Math.round(byStage[c].done / byStage[c].total * 100);
            stages.push(byStage[c]);
          }
        });
        return {
          total: all.length,
          done,
          todo,
          over,
          week,
          ontime: all.length ? Math.round(done / all.length * 100) : 0,
          stages
        };
      }
      function revOf(no) {
        return state().rev[no] || 0;
      }
      function addRevision(no, reason, newT0) {
        var no1 = deny("editInfo");
        if (no1) return no1;
        var s = state();
        var cur = s.rev[no] || 0;
        s.rev[no] = cur + 1;
        s.revs.push({
          no,
          rev: cur + 1,
          reason,
          t0: newT0 || "",
          by: seed.PEOPLE_MAP[s.user] ? seed.PEOPLE_MAP[s.user].name : "",
          at: u.now()
        });
        s.logs.unshift({
          id: logId(),
          no,
          name: "\u4FEE\u6A21 R" + (cur + 1) + "\uFF1A" + reason,
          from: "R" + cur,
          to: "R" + (cur + 1),
          by: seed.PEOPLE_MAP[s.user] ? seed.PEOPLE_MAP[s.user].name : "",
          byId: s.user,
          at: u.now()
        });
        commit(s);
        return { ok: true, rev: cur + 1 };
      }
      function reset() {
        if (cloudState.status === "on" || cloudState.status === "busy") {
          return { ok: false, msg: "\u5DF2\u63A5\u5165\u4E91\u7AEF\uFF0C\u91CD\u7F6E\u4F1A\u6E05\u6389\u5168\u7EC4\u7684\u8BB0\u5F55\uFF0C\u5DF2\u7981\u7528" };
        }
        var s = initState();
        commit(s);
        return s;
      }
      module.exports = {
        bootstrap,
        reset,
        listMolds,
        groups,
        allStats,
        moldStat,
        getMold,
        supply,
        procOverview,
        // 供应商名录
        suppliers,
        supOptions,
        supName,
        supById,
        addSupplier,
        supplierOp,
        supplierSync,
        supplierSyncRetry,
        toggleSupplier,
        // 外发分派
        assignOf,
        setAssign,
        assignOptions,
        taskInfo,
        personName,
        // 建号与档案
        createMold,
        updateMold,
        delMold,
        // 删除模号：服务端验角色 + 本人登录密码
        moldDoc,
        setDesign,
        // 齐套装配
        assemblyOf,
        designOf,
        markFlow,
        canDo,
        myPerm,
        visibleMolds,
        visibleStats,
        addPart,
        // 新建零件（全员，不用密码）
        renamePart,
        // 零件改名 / 改承接方式（要本人密码）
        removePart,
        // 删除零件（要本人密码）
        moldPartsFor,
        permGroups: perm.GROUP_NAME,
        scopeOf: perm.scopeOf,
        capsOf: perm.capsOf,
        capsDef: perm.CAPS,
        cats: seed.CATS,
        overview,
        partsOf,
        updateTask,
        setProcMode,
        simulateConcurrentEdit,
        logs,
        allLogs,
        setUser,
        // 成员与名额
        members,
        quota,
        setQuota,
        addMember,
        removeMember,
        groupList: perm.groupList,
        // 鉴权（HttpOnly Cookie 会话 + CSRF）
        login,
        logout,
        whoami,
        roster,
        changePwd,
        createAccount,
        resetPwd,
        onUnauth,
        getCsrf,
        setAuthUser,
        getAuthUser,
        // 已废弃的本地密码接口（恒返回拒绝，仅为兼容残留调用）
        verifyPwd,
        setPwd,
        checkAuth,
        hasPwd,
        hydrate,
        cloudInfo,
        bindMember,
        cloudSignIn,
        cloudSignOut,
        cloudRetry,
        getUser,
        myNodes,
        myStat,
        revOf,
        addRevision,
        nextStatus: function(st) {
          return NEXT[st] || "doing";
        },
        stText: function(st) {
          return ST_TEXT[st] || st;
        }
      };
    }
  });

  // site/js/entry.js
  (function() {
    if (typeof window === "undefined") return;
    if (!window.wx) window.wx = {};
    window.wx.getStorageSync = function(k) {
      try {
        var v = localStorage.getItem(k);
        return v ? JSON.parse(v) : "";
      } catch (e) {
        return "";
      }
    };
    window.wx.setStorageSync = function(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {
      }
    };
    window.wx.removeStorageSync = function(k) {
      try {
        localStorage.removeItem(k);
      } catch (e) {
      }
    };
    window.wx.showToast = function(o) {
      try {
        window.dispatchEvent(new CustomEvent("app-toast", { detail: o }));
      } catch (e) {
      }
    };
    window.wx.showModal = function() {
    };
    window.wx.navigateTo = function() {
    };
    window.wx.switchTab = function() {
    };
    window.wx.setClipboardData = function() {
    };
    window.wx.getSystemInfoSync = function() {
      return { windowWidth: 375 };
    };
    var store = require_store();
    window.store = store;
  })();
})();

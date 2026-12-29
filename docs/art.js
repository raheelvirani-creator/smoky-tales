/* Drawn stand-ins for products that have no photo yet. Original artwork. */
(function (root) {
  'use strict';
  const shine = d => `<path d="${d}" fill="#fff" opacity=".32"/>`;
  const shade = d => `<path d="${d}" fill="#000" opacity=".16"/>`;
  const floor = (x, y, r) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r / 9}" fill="#000" opacity=".12"/>`;
  const ART = {
    cigar: (a, b) => `${floor(100, 158, 76)}
      <g transform="rotate(-24 100 100)"><rect x="18" y="82" width="158" height="36" rx="17" fill="${a}"/>
      ${shade('M22 104h150a17 17 0 0 1-14 14H36a17 17 0 0 1-14-14z')}${shine('M36 87h118v5H36z')}
      <path d="M160 82h2a18 18 0 0 1 0 36h-2z" fill="#D9D4CC"/><path d="M168 86a18 18 0 0 1 0 28z" fill="#FF7A1A"/>
      <path d="M54 81h30v38H54z" fill="${b}"/><path d="M54 87h30v3H54zM54 110h30v3H54z" fill="#fff" opacity=".75"/><circle cx="69" cy="100" r="7" fill="#fff" opacity=".9"/></g>`,
    hookah: (a, b) => `${floor(98, 186, 48)}
      <path d="M118 88c46-12 62 22 44 50-14 22-40 10-30-8" fill="none" stroke="#27251F" stroke-width="7" stroke-linecap="round"/>
      <path d="M131 131l-9 13" stroke="${b}" stroke-width="9" stroke-linecap="round"/>
      <path d="M92 50h16v70H92z" fill="${b}"/>${shade('M101 50h7v70h-7z')}
      <ellipse cx="100" cy="60" rx="24" ry="5" fill="${b}"/><circle cx="100" cy="87" r="13" fill="${b}"/><path d="M100 82h20v11h-20z" fill="${b}"/>
      <path d="M84 28h32l-7 24H91z" fill="${a}"/>${shine('M89 32h6l3 16h-4z')}
      <path d="M86 20h12v9H86zM101 17h13v12h-13z" fill="#3B3B3B"/><path d="M88 26h8v3h-8zM103 26h9v3h-9z" fill="#FF7A1A"/>
      <path d="M88 116h24c0 14 32 22 32 48 0 14-10 22-22 22H78c-12 0-22-8-22-22 0-26 32-34 32-48z" fill="${a}"/>
      ${shade('M58 158c20 8 64 8 84 0 3 18-6 28-20 28H78c-14 0-23-10-20-28z')}${shine('M84 134c-12 8-18 16-18 28h7c0-12 6-19 15-24z')}
      <path d="M86 113h28v8H86z" fill="${b}"/>`,
    vape: (a, b) => `${floor(100, 184, 40)}
      <path d="M84 18h32l-4 24H88z" fill="#27251F"/><rect x="74" y="40" width="52" height="34" rx="6" fill="${b}" opacity=".85"/>
      <path d="M80 58h40v12H80z" fill="#FF9F2E" opacity=".7"/><rect x="66" y="68" width="68" height="116" rx="16" fill="${a}"/>
      ${shade('M112 68h6a16 16 0 0 1 16 16v84a16 16 0 0 1-16 16h-6z')}${shine('M74 84h6v80h-6z')}
      <circle cx="100" cy="106" r="13" fill="${b}"/><circle cx="100" cy="106" r="8" fill="#fff" opacity=".45"/><rect x="88" y="142" width="24" height="5" rx="2" fill="${b}"/>`,
    pipe: (a, b) => `${floor(98, 184, 54)}
      <path d="M124 128l32-34" stroke="${a}" stroke-width="10" stroke-linecap="round"/><path d="M144 78l26 24-10 9-25-23z" fill="${b}"/>
      <path d="M82 26h32v74c0 10 40 48 40 66 0 11-8 18-19 18H61c-11 0-19-7-19-18 0-18 40-56 40-66z" fill="${a}" opacity=".78"/>
      <path d="M54 146h88c7 9 12 15 12 20 0 11-8 18-19 18H61c-11 0-19-7-19-18 0-5 5-11 12-20z" fill="${a}"/>
      ${shine('M88 34h6v70c0 10-24 34-32 50h-7c8-18 33-42 33-52z')}<rect x="76" y="18" width="44" height="11" rx="5" fill="${b}"/><path d="M80 78h36v9H80z" fill="${b}"/>`,
    papers: (a, b) => `${floor(100, 160, 74)}
      <g transform="rotate(-8 100 100)"><path d="M36 58h128v36H36z" fill="#F7EBD3"/><path d="M44 48h112v40H44z" fill="#fff"/><path d="M44 62h112" stroke="#E4D6BB" stroke-width="2"/>
      <rect x="26" y="82" width="148" height="62" rx="5" fill="${a}"/>${shade('M26 128h148v11a5 5 0 0 1-5 5H31a5 5 0 0 1-5-5z')}
      <path d="M26 98h148v24H26z" fill="${b}"/><path d="M58 110c10-14 20 12 32 0s20-12 30 0 16 8 24-2" fill="none" stroke="${a}" stroke-width="5" stroke-linecap="round"/></g>`,
    lighter: (a, b) => `${floor(100, 186, 40)}
      <path d="M92 48c-14-16 6-22 2-40 18 10 26 26 12 40z" fill="#FF7A1A"/><path d="M96 48c-6-9 4-12 3-22 9 7 11 15 5 22z" fill="#FFE27A"/>
      <rect x="72" y="58" width="56" height="26" rx="3" fill="#C9CDD1"/><rect x="82" y="46" width="22" height="16" rx="2" fill="#9AA1A7"/><circle cx="116" cy="56" r="10" fill="#6C7780"/>
      <rect x="64" y="80" width="72" height="106" rx="9" fill="${a}"/>${shade('M114 80h13a9 9 0 0 1 9 9v88a9 9 0 0 1-9 9h-13z')}${shine('M72 92h7v82h-7z')}
      <path d="M100 104c-3 18-18 22-14 40 3 14 27 14 29-2 1-10-6-13-6-22-4 4-6 8-6 12-4-8 2-18-3-28z" fill="${b}"/>`,
    grinder: (a, b) => `${floor(100, 170, 66)}
      <path d="M40 78v68c0 14 27 24 60 24s60-10 60-24V78z" fill="${a}"/>${shade('M124 78h36v68c0 9-14 17-36 21z')}
      <path d="M40 106c0 14 27 24 60 24s60-10 60-24v8c0 14-27 24-60 24s-60-10-60-24z" fill="#000" opacity=".22"/>
      <g stroke="#fff" stroke-width="3" opacity=".35"><path d="M50 92v20M62 98v21M76 102v21M92 104v21M108 104v21"/></g>
      <ellipse cx="100" cy="74" rx="60" ry="25" fill="${a}"/><ellipse cx="100" cy="74" rx="60" ry="25" fill="#fff" opacity=".22"/><ellipse cx="100" cy="74" rx="44" ry="17" fill="${b}"/>
      <path d="M78 74c8-10 14 8 22 0s14-8 22 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
    can: (a, b) => `${floor(100, 186, 42)}
      <path d="M70 26h60l8 16v128l-8 14H70l-8-14V42z" fill="#C9CDD1"/><path d="M62 44h76v124H62z" fill="${a}"/>
      <path d="M62 126c24-34 48 12 76-24v66H62z" fill="${b}"/>${shade('M118 44h20v124h-20z')}${shine('M70 48h7v114h-7z')}
      <ellipse cx="100" cy="27" rx="30" ry="6" fill="#E8EBED"/><path d="M92 25h15v4H92z" fill="#8A9299"/><circle cx="98" cy="82" r="19" fill="#fff" opacity=".9"/><path d="M98 71c-4 8-9 10-9 16a9 9 0 0 0 18 0c0-6-5-8-9-16z" fill="${a}"/>`,
    chips: (a, b) => `${floor(100, 184, 50)}
      <path d="M52 24l8 6 8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6 8-6c-5 50-5 104 2 158l-8-5-8 5-9-5-9 5-9-5-9 5-9-5-9 5-9-5-9 5-9-5-9 5c7-54 7-108 0-158z" fill="${a}"/>
      <path d="M53 68c30 14 64 14 94 0l1 60c-30 14-66 14-96 0z" fill="${b}"/>${shade('M128 26l12 2 8-4c-5 50-5 104 2 158l-14-3c-8-50-10-100-8-153z')}${shine('M62 40h7c3 44 3 86-1 126h-7c4-40 4-84 1-126z')}
      <ellipse cx="86" cy="102" rx="19" ry="12" fill="#F3A93B" transform="rotate(-18 86 102)"/><ellipse cx="114" cy="106" rx="19" ry="12" fill="#E68A1E" transform="rotate(14 114 106)"/>`,
    bottle: (a, b) => `${floor(100, 186, 36)}
      <path d="M88 14h24v16H88z" fill="#27251F"/><path d="M90 30h20v14c0 10 22 16 22 36v96a10 10 0 0 1-10 10H78a10 10 0 0 1-10-10V80c0-20 22-26 22-36z" fill="${a}"/>
      <path d="M68 92h64v56H68z" fill="${b}"/>${shade('M118 60c8 6 14 10 14 20v96a10 10 0 0 1-10 10h-10V60z')}${shine('M76 82h6v92h-6z')}<circle cx="100" cy="120" r="14" fill="#fff" opacity=".85"/>`,
    box: (a, b) => `${floor(100, 176, 62)}
      <path d="M42 62l92-14v124l-92 4z" fill="${a}"/><path d="M134 48l26 16v100l-26 8z" fill="${a}"/>${shade('M134 48l26 16v100l-26 8z')}<path d="M42 62l92-14 26 16-90 13z" fill="${a}"/>${shine('M42 62l92-14 26 16-90 13z')}
      <path d="M42 96l92-10v50l-92 8z" fill="${b}"/><path d="M58 120c10-14 20 10 30 0s20-12 30-2" fill="none" stroke="${a}" stroke-width="6" stroke-linecap="round"/>`,
    tin: (a, b) => `${floor(100, 168, 66)}
      <path d="M38 76v72c0 11 28 19 62 19s62-8 62-19V76z" fill="${a}"/>${shade('M126 76h36v72c0 8-14 14-36 17z')}
      <path d="M38 98c0 11 28 19 62 19s62-8 62-19v36c0 11-28 19-62 19s-62-8-62-19z" fill="${b}"/>
      <ellipse cx="100" cy="72" rx="64" ry="21" fill="${a}"/><ellipse cx="100" cy="68" rx="64" ry="21" fill="${a}"/><ellipse cx="100" cy="68" rx="64" ry="21" fill="#fff" opacity=".2"/><ellipse cx="100" cy="68" rx="49" ry="14" fill="none" stroke="#fff" stroke-width="3" opacity=".7"/>`
  };
  const svg = (art, a, b) => `<svg viewBox="0 0 200 200" aria-hidden="true">${(ART[art] || ART.tin)(a, b)}</svg>`;

  root.SmokyArt = { svg };
})(self);

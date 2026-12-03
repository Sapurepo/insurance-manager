// 보험사별 설계사 전산(영업 포털) 주소. 각 보험사가 공개한 주소이며 보험사 사정으로 바뀔 수 있다.
// 2026-12-03 에 정리했다. 바뀐 주소를 알게 되면 여기만 고친다.
export interface InsurerPortal {
  name: string;
  url: string;
  group: "생명보험" | "손해보험";
}

export const INSURER_PORTALS: InsurerPortal[] = [
  {
    name: "미래에셋생명",
    url: "https://www.loveageplan.com/",
    group: "생명보험",
  },
  {
    name: "한화생명",
    url: "https://hmp.hanwhalife.com/online/ga",
    group: "생명보험",
  },
  {
    name: "삼성생명",
    url: "https://nconnectplus.samsunglife.com:10443/gasso/login",
    group: "생명보험",
  },
  { name: "교보생명", url: "https://ga.kyobo.com/", group: "생명보험" },
  {
    name: "흥국생명",
    url: "https://sales.heungkuklife.co.kr/login.html",
    group: "생명보험",
  },
  {
    name: "푸본현대생명",
    url: "https://ez.fubonhyundai.com/wsOnl/main.jsp",
    group: "생명보험",
  },
  {
    name: "iM라이프",
    url: "https://fgs.imlifeins.co.kr:8443/",
    group: "생명보험",
  },
  { name: "KDB생명", url: "https://psfa.kdblife.co.kr/", group: "생명보험" },
  { name: "KB라이프생명", url: "https://sfa.kblife.co.kr/", group: "생명보험" },
  { name: "DB생명", url: "https://ga.idblife.com/", group: "생명보험" },
  { name: "동양생명", url: "https://1004.myangel.co.kr/", group: "생명보험" },
  {
    name: "NH농협생명",
    url: "https://sfa.nhlife.co.kr:8443/",
    group: "생명보험",
  },
  { name: "ABL생명", url: "https://ga.abllife.co.kr/", group: "생명보험" },
  { name: "카디프생명", url: "https://ga.cardif.co.kr/", group: "생명보험" },
  { name: "AIA생명", url: "https://imap.aia.co.kr/", group: "생명보험" },
  { name: "라이나생명", url: "https://ga.lina.co.kr/", group: "생명보험" },
  {
    name: "메트라이프생명",
    url: "https://metplus.metlife.co.kr/",
    group: "생명보험",
  },
  { name: "IBK연금보험", url: "https://sf.ibki.co.kr/", group: "생명보험" },
  {
    name: "신한라이프",
    url: "https://ga.shinhanlife.co.kr/",
    group: "생명보험",
  },
  {
    name: "처브라이프",
    url: "https://esmart.chubblife.co.kr/",
    group: "생명보험",
  },
  { name: "하나생명", url: "https://ga.hanalife.co.kr/", group: "생명보험" },
  {
    name: "메리츠화재",
    url: "https://sales.meritzfire.com/",
    group: "손해보험",
  },
  {
    name: "삼성화재",
    url: "https://login.samsungfire.com/nl/p/login/ui/SPGENLP00000",
    group: "손해보험",
  },
  { name: "DB손해보험", url: "https://www.mdbins.com/", group: "손해보험" },
  { name: "현대해상", url: "https://sp.hi.co.kr/", group: "손해보험" },
  {
    name: "KB손해보험",
    url: "https://nsales.kbinsure.co.kr/eus/ch/ch_index.jsp",
    group: "손해보험",
  },
  {
    name: "흥국화재",
    url: "https://sales.heungkukfire.co.kr/",
    group: "손해보험",
  },
  {
    name: "한화손해보험",
    url: "https://portal.hwgeneralins.com/",
    group: "손해보험",
  },
  { name: "라이나손해보험", url: "https://ga.linagi.com/", group: "손해보험" },
  {
    name: "NH농협손해보험",
    url: "https://ss.nhfire.co.kr/",
    group: "손해보험",
  },
  {
    name: "하나손해보험",
    url: "https://sfa.saleshana.com/",
    group: "손해보험",
  },
  {
    name: "롯데손해보험",
    url: "https://lottero.lotteins.co.kr/",
    group: "손해보험",
  },
  {
    name: "MG손해보험",
    url: "https://mganet.mggeneralins.com/",
    group: "손해보험",
  },
  {
    name: "AIG손해보험",
    url: "https://aigen-ga.aig.co.kr/",
    group: "손해보험",
  },
];

/** 이름으로 찾는다. 띄어쓰기·대소문자는 무시한다. */
export function searchPortals(query: string, portals = INSURER_PORTALS) {
  const q = query.replace(/\s/g, "").toLowerCase();
  return q
    ? portals.filter((p) => p.name.replace(/\s/g, "").toLowerCase().includes(q))
    : portals;
}

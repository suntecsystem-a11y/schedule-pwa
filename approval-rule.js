/*
 * 承認の決まり（HALO 本体 index.html・申請アプリ apply-pwa・HALO Lite lite.html で共通。2026-12-04）
 *
 * 前は3つの画面に同じものを書き写していて、1か所だけ直すと画面によって承認ボタンが出る人と出ない人が分かれる恐れがあった。
 * 変えるときはここと、Worker（halo-worker の worker/src/users.js の APPROVAL_DEPT_ALIAS と events.js の canApprove）、gas.gs を同じにする。
 */

// 主任のいない部署の承認を、ほかの部署の主任に任せる（事務・設計・検査の人は、製造の主任が承認する）
const APPROVAL_DEPT_ALIAS = {
  '事務': '製造',
  '設計': '製造',
  '検査': '製造',
};

// 承認のときに見る部署（読み替えがあれば読み替え先）
function approvalDept(dept) {
  return APPROVAL_DEPT_ALIAS[dept] || dept;
}

// approver（{ id, role, dept }）が、applicantDept の人の申請を承認できるか。
// 承認者を指名してあればその人だけ。主任より上（一般・主任以外の役職）はどの部署も。主任は読み替えた同じ部署だけ。
// ※主任より上の全部署承認は一時的な対応。承認フロー整理後に見直す想定
function canApproveFor(approver, applicantDept, designatedApprover) {
  if (designatedApprover) return String(approver.id) === String(designatedApprover);
  const role = approver.role || '';
  if (role && role !== '一般' && role !== '主任') return true;
  return role === '主任' && approver.dept === approvalDept(applicantDept);
}

// 予定を入れるときに選べる承認者（me＝申請する本人、users＝名簿、evType＝予定の種類）。部署・名前の順に並べる。
// 主任が在宅を申請するときは、主任より上の人だけ
function approverCandidates(me, users, evType) {
  const eff = approvalDept(me.dept || '') || '';
  return users.filter(u => {
    if (!u.role || u.role === '一般' || String(u.id) === String(me.id)) return false;
    if (evType === '在宅' && me.role === '主任') return u.role !== '主任';
    if (u.role === '主任') return u.dept === eff;
    return true;
  }).sort((a, b) => (a.dept || '').localeCompare(b.dept || '') || (a.name || '').localeCompare(b.name || ''));
}

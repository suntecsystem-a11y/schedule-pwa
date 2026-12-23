/*
 * HALO の kintone タブ（kintone.html）の中身。2026-12-23〜（No220）
 *
 * もとは kintone の「工程・仕損 一括登録」（生産管理 91・生産管理（装置）274）。並び・言葉・探し方は、それに合わせてある。
 * 91 と 274 の違い（項目名・工程の並び・検索の条件）は Worker の mfg.js の表だけに置き、mfgInit で受け取る。
 * ここには書かない（このリポジトリは公開なので、項目名を置かない）。
 */
(function () {
'use strict';
const API = 'https://schedule-worker.suntec-halo.workers.dev/'; // 開発用の写しでは build-dev-pwa.js が開発用の Worker に置き換える
const PAGE = 200; // Worker（mfg.js の PAGE）と同じ。ちょうどこの件数が返ったら、続きを取りに行く

// ---------- 言葉（HALO の設定の言語 sch_lang に合わせる） ----------
const L = {
ja: {
 back: '‹ HALOに戻る', bh: '備品出庫', steps: '対象を選ぶ|実行内容|工程情報|時間計測|登録', next: '次へ', prev: '戻る', picked: '選択 {n}件', pickFirst: '対象を選んでください',
 scan: 'QRを読み取る', scanT: 'QRコードを枠の中に入れてください', scanStop: 'やめる', scanOn: 'カメラを準備しています…',
 camDeny: 'カメラの使用が許可されていません。ブラウザのカメラの許可を確かめてください。', camNone: 'カメラが見つかりません。', camBusy: 'カメラを使えません。ほかのアプリで使っていないか確かめてください。', camOld: 'このブラウザではカメラを使えません。', camFail: 'カメラを起動できませんでした。', qrLib: 'QRを読む部品を読み込めませんでした。',
 qrOther: 'このQRは使えません（生産管理・生産管理（装置）のQRではありません）', qrNone: '番号 {n} の製品が見つかりません', qrOk: 'QRを読み取りました',
 doneT: '完了しています', doneP: '{m}（ID {n}）は完了した製品です。開きますか？', open: '開く', cancel: 'やめる',
 s91: '対象レコードを検索', s274: '検索して選ぶ', h91: '型式・号機・レコード番号で探せます。条件を2つ以上入れると、どれかに当てはまるものが出ます。', h274: '見つかった装置は、下のカードに足されて選ばれます。条件を2つ以上入れると、どれかに当てはまるものが出ます。',
 'k.model91': '型式', 'k.model274': '装置型式', 'k.unit': '号機', 'k.id': 'レコード番号', 'k.dev': '装置先行手配番号', 'k.ord': '顧客発注番号', 'p.unit': '例：37（この文字を含む号機）', 'p.id': '例：1001（数字だけ）', 'p.any': '一部だけでも探せます',
 del: '削除', add: '＋条件', incDone: '完了分も含める', find: '検索', findPick: '検索して選択', needCond: '検索条件を1件以上入れてください', idNum: 'レコード番号は数字だけで入れてください', found: '{n}件ありました', foundPick: '{n}件を選びました（下のカードに追加）', none: '対象がありません',
 start: 'QRを読むか、条件を入れて検索してください。', r91: '検索結果', r274: '対象の装置', rqr: 'QRで読んだ製品', cnt: '表示 {v}件 ／ 全 {n}件', cntP: ' ／ 選択 {n}件', allSel: 'すべて選択', allVis: '表示中をすべて選択', allDev: '全部の装置に戻す',
 fUnit: '号機で選ぶ', fStep: '次の工程で絞る', fWait: '待ち工程で絞り込み', all: 'すべて', noUnit: '号機なし', wait: '{s}待ち', done: '完了', clr: '絞り込み解除', q: '型式・号機・手配番号で絞り込み', showDone: '完了も表示', reload: '再読み込み', ken: '{n}件',
 empty91: '表示できるものがありません。製造拠点のチェックと絞り込みを確かめてください。', empty274: '対象の装置がありません。', nashi: 'なし', noModel: '（型式なし）', qty: '{n}式', due: '納期 {d}', noDue: '納期未定', ng: 'NG戻し', parts: '部品 ', har: 'ハーネス ', harNg: 'ハーネス未完了 ', scrap: '仕損 ', noNum: '番号なし',
 soonMode: 'ここで「工程登録のみ・仕損登録のみ・工程登録＋仕損登録・工程取消」を選びます。作成中です（生産管理は No221、生産管理（装置）は No222）。', soonProc: '作業日・工程名を選ぶところです。作成中です（No221・No222）。', soonReg: '内容を確かめて登録するところです。作成中です（No221・No222）。いまは、まだ登録されません。', soonBh: '備品出庫は、生産管理と生産管理（装置）のあとに作ります。それまでは、今の kintone の画面を使ってください。', making: '作成中',
 worker: '作業者', sel: '選択してください', workerH: 'ログインした人と、名簿の組織名が「製造」「検査」の人が出ます。', needWorker: '作業者を選んでください',
 time: '作業時間', tStart: 'スタート', tCont: '続きから', tStop: 'ストップ', tReset: 'リセット', manSec: '手で入れる（秒）', manMin: '手で入れる（分）', manPh: '例：{n}', apply: '反映', manNote: '手で入れた時間です。登録すると「手動入力」の印が付きます。', tNote: 'ストップしたあと、もう一度押すと続きから足されます。画面を閉じても、このタブレットに残ります。', needTime: '時間を計るか、手で入れてください', needNum: '0より大きい数を入れてください',
 resetT: '時間を 0 に戻しますか？', resetGo: '0 に戻す', restT: '前回の時間が残っています', restP: '続きから計りますか？「使わない」を選ぶと 0 に戻ります。', restNo: '使わない', restYes: '続きから',
 loading: '読み込んでいます…', searching: '検索しています…', netErr: '通信できませんでした。電波を確かめて、もう一度押してください。', again: 'もう一度',
 loginT: 'ログイン', loginH: 'HALO と同じ社員番号と PIN で入ります。', expT: 'ログインが切れました', expH: '入り直すと、続きから使えます。選んだ製品と時間は残っています。', emp: '社員番号', pin: 'PIN', login: 'ログイン', toHalo: 'HALOに戻る', needLogin: '社員番号と PIN を入れてください', locked: 'しばらくロックされています。15分ほど待ってから、もう一度入れてください。', backIn: '入り直しました。続きから使えます',
 noT: 'kintone の画面は使えません', noP: '社員のうち、いまは開発の担当だけが使えます（作っている途中です）。協力会社の人は使えません。', stopT: '画面を開けませんでした',
},
vi: {
 back: '‹ Về HALO', bh: 'Xuất vật tư', steps: 'Chọn đối tượng|Nội dung|Công đoạn|Đo thời gian|Đăng ký', next: 'Tiếp', prev: 'Quay lại', picked: 'Đã chọn {n}', pickFirst: 'Hãy chọn đối tượng',
 scan: 'Quét mã QR', scanT: 'Đưa mã QR vào trong khung', scanStop: 'Dừng', scanOn: 'Đang mở camera…',
 camDeny: 'Chưa cho phép dùng camera. Hãy kiểm tra quyền camera của trình duyệt.', camNone: 'Không tìm thấy camera.', camBusy: 'Không dùng được camera. Hãy kiểm tra ứng dụng khác có đang dùng không.', camOld: 'Trình duyệt này không dùng được camera.', camFail: 'Không mở được camera.', qrLib: 'Không tải được phần đọc QR.',
 qrOther: 'Không dùng được mã QR này (không phải mã của 生産管理・生産管理（装置）)', qrNone: 'Không tìm thấy sản phẩm số {n}', qrOk: 'Đã đọc mã QR',
 doneT: 'Đã hoàn thành', doneP: '{m} (ID {n}) là sản phẩm đã hoàn thành. Bạn có muốn mở không?', open: 'Mở', cancel: 'Hủy',
 s91: 'Tìm sản phẩm', s274: 'Tìm và chọn', h91: 'Tìm theo mã kiểu, số máy, số bản ghi. Nếu nhập từ 2 điều kiện, sẽ hiện những mục khớp một trong số đó.', h274: 'Thiết bị tìm thấy sẽ được thêm vào bên dưới và được chọn. Nếu nhập từ 2 điều kiện, sẽ hiện những mục khớp một trong số đó.',
 'k.model91': 'Mã kiểu', 'k.model274': 'Mã kiểu thiết bị', 'k.unit': 'Số máy', 'k.id': 'Số bản ghi', 'k.dev': '装置先行手配番号', 'k.ord': '顧客発注番号', 'p.unit': 'VD: 37 (số máy có chứa chữ này)', 'p.id': 'VD: 1001 (chỉ số)', 'p.any': 'Có thể nhập một phần',
 del: 'Xóa', add: '＋ Điều kiện', incDone: 'Gồm cả đã hoàn thành', find: 'Tìm', findPick: 'Tìm và chọn', needCond: 'Hãy nhập ít nhất 1 điều kiện', idNum: 'Số bản ghi chỉ nhập chữ số', found: 'Tìm thấy {n}', foundPick: 'Đã chọn {n} (thêm vào bên dưới)', none: 'Không có đối tượng',
 start: 'Hãy quét mã QR hoặc nhập điều kiện để tìm.', r91: 'Kết quả', r274: 'Thiết bị', rqr: 'Sản phẩm đã quét QR', cnt: 'Hiện {v} / Tất cả {n}', cntP: ' / Đã chọn {n}', allSel: 'Chọn tất cả', allVis: 'Chọn tất cả đang hiện', allDev: 'Hiện lại tất cả thiết bị',
 fUnit: 'Chọn theo số máy', fStep: 'Lọc theo công đoạn tiếp theo', fWait: 'Lọc theo công đoạn đang chờ', all: 'Tất cả', noUnit: 'Không có số máy', wait: 'Chờ {s}', done: 'Hoàn thành', clr: 'Bỏ lọc', q: 'Lọc theo mã kiểu, số máy, số đặt hàng', showDone: 'Hiện cả đã hoàn thành', reload: 'Tải lại', ken: '{n}',
 empty91: 'Không có gì để hiện. Hãy kiểm tra mục nơi sản xuất và bộ lọc.', empty274: 'Không có thiết bị.', nashi: 'Không có', noModel: '(Không có mã kiểu)', qty: '{n} bộ', due: 'Hạn {d}', noDue: 'Chưa có hạn', ng: 'Trả lại do NG', parts: 'Linh kiện ', har: 'Dây ', harNg: 'Dây chưa xong ', scrap: 'Hỏng ', noNum: 'Không có số',
 soonMode: 'Nơi chọn nội dung đăng ký. Đang làm (No221・No222).', soonProc: 'Nơi chọn ngày làm và công đoạn. Đang làm (No221・No222).', soonReg: 'Nơi kiểm tra và đăng ký. Đang làm (No221・No222). Hiện chưa đăng ký được.', soonBh: 'Xuất vật tư sẽ làm sau. Cho đến lúc đó, hãy dùng màn hình kintone hiện tại.', making: 'Đang làm',
 worker: 'Người làm', sel: 'Hãy chọn', workerH: 'Hiện người đã đăng nhập và người thuộc bộ phận 製造・検査.', needWorker: 'Hãy chọn người làm',
 time: 'Thời gian làm', tStart: 'Bắt đầu', tCont: 'Tiếp tục', tStop: 'Dừng', tReset: 'Đặt lại', manSec: 'Nhập tay (giây)', manMin: 'Nhập tay (phút)', manPh: 'VD: {n}', apply: 'Áp dụng', manNote: 'Thời gian nhập tay. Khi đăng ký sẽ có dấu 「手動入力」.', tNote: 'Sau khi dừng, bấm lại sẽ cộng tiếp. Dù đóng màn hình, thời gian vẫn còn trên máy tính bảng này.', needTime: 'Hãy đo thời gian hoặc nhập tay', needNum: 'Hãy nhập số lớn hơn 0',
 resetT: 'Đặt thời gian về 0?', resetGo: 'Đặt về 0', restT: 'Còn thời gian lần trước', restP: 'Bạn có muốn đo tiếp không? Nếu chọn "Không dùng", sẽ về 0.', restNo: 'Không dùng', restYes: 'Tiếp tục',
 loading: 'Đang tải…', searching: 'Đang tìm…', netErr: 'Không kết nối được. Hãy kiểm tra sóng và bấm lại.', again: 'Thử lại',
 loginT: 'Đăng nhập', loginH: 'Dùng mã nhân viên và PIN giống HALO.', expT: 'Đã hết phiên đăng nhập', expH: 'Đăng nhập lại để dùng tiếp. Sản phẩm đã chọn và thời gian vẫn còn.', emp: 'Mã nhân viên', pin: 'PIN', login: 'Đăng nhập', toHalo: 'Về HALO', needLogin: 'Hãy nhập mã nhân viên và PIN', locked: 'Đang bị khóa. Hãy đợi khoảng 15 phút rồi thử lại.', backIn: 'Đã đăng nhập lại. Bạn có thể dùng tiếp',
 noT: 'Không dùng được màn hình kintone', noP: 'Hiện chỉ người phụ trách phát triển dùng được (đang làm). Người của công ty đối tác không dùng được.', stopT: 'Không mở được màn hình',
},
ne: {
 back: '‹ HALO मा फर्कनुहोस्', bh: 'सामान निकासी', steps: 'छान्नुहोस्|काम|प्रक्रिया|समय|दर्ता', next: 'अर्को', prev: 'पछाडि', picked: '{n} छानियो', pickFirst: 'पहिले छान्नुहोस्',
 scan: 'QR पढ्नुहोस्', scanT: 'QR कोड फ्रेमभित्र राख्नुहोस्', scanStop: 'रोक्नुहोस्', scanOn: 'क्यामेरा खुल्दैछ…',
 camDeny: 'क्यामेराको अनुमति छैन। ब्राउजरको क्यामेरा अनुमति जाँच्नुहोस्।', camNone: 'क्यामेरा भेटिएन।', camBusy: 'क्यामेरा चलाउन सकिएन। अरू एपले चलाइरहेको छ कि जाँच्नुहोस्।', camOld: 'यो ब्राउजरमा क्यामेरा चल्दैन।', camFail: 'क्यामेरा खोल्न सकिएन।', qrLib: 'QR पढ्ने भाग लोड भएन।',
 qrOther: 'यो QR चल्दैन (生産管理・生産管理（装置）को QR होइन)', qrNone: 'नम्बर {n} को उत्पादन भेटिएन', qrOk: 'QR पढियो',
 doneT: 'पूरा भइसकेको छ', doneP: '{m} (ID {n}) पूरा भइसकेको उत्पादन हो। खोल्ने हो?', open: 'खोल्नुहोस्', cancel: 'रद्द',
 s91: 'उत्पादन खोज्नुहोस्', s274: 'खोजेर छान्नुहोस्', h91: 'मोडेल, मेसिन नम्बर, रेकर्ड नम्बरले खोज्न सकिन्छ। २ वटाभन्दा बढी सर्त राखे, कुनै एक मिल्ने देखिन्छ।', h274: 'भेटिएको मेसिन तल थपिएर छानिन्छ। २ वटाभन्दा बढी सर्त राखे, कुनै एक मिल्ने देखिन्छ।',
 'k.model91': 'मोडेल', 'k.model274': 'मेसिन मोडेल', 'k.unit': 'मेसिन नम्बर', 'k.id': 'रेकर्ड नम्बर', 'k.dev': '装置先行手配番号', 'k.ord': '顧客発注番号', 'p.unit': 'जस्तै: 37', 'p.id': 'जस्तै: 1001 (अंक मात्र)', 'p.any': 'केही अक्षर मात्र भए पनि हुन्छ',
 del: 'हटाउनुहोस्', add: '＋ सर्त', incDone: 'पूरा भएको पनि', find: 'खोज्नुहोस्', findPick: 'खोजेर छान्नुहोस्', needCond: 'कम्तीमा १ सर्त राख्नुहोस्', idNum: 'रेकर्ड नम्बर अंक मात्र राख्नुहोस्', found: '{n} वटा भेटियो', foundPick: '{n} वटा छानियो (तल थपियो)', none: 'केही छैन',
 start: 'QR पढ्नुहोस् वा सर्त राखेर खोज्नुहोस्।', r91: 'नतिजा', r274: 'मेसिनहरू', rqr: 'QR ले पढेको उत्पादन', cnt: 'देखिएको {v} / जम्मा {n}', cntP: ' / छानिएको {n}', allSel: 'सबै छान्नुहोस्', allVis: 'देखिएका सबै छान्नुहोस्', allDev: 'सबै मेसिन देखाउनुहोस्',
 fUnit: 'मेसिन नम्बरले छान्नुहोस्', fStep: 'अर्को प्रक्रियाले छान्नुहोस्', fWait: 'पर्खिरहेको प्रक्रियाले छान्नुहोस्', all: 'सबै', noUnit: 'नम्बर छैन', wait: '{s} पर्खँदै', done: 'पूरा', clr: 'फिल्टर हटाउनुहोस्', q: 'मोडेल, मेसिन नम्बर, अर्डर नम्बरले छान्नुहोस्', showDone: 'पूरा भएको पनि देखाउनुहोस्', reload: 'फेरि लोड', ken: '{n}',
 empty91: 'देखाउने केही छैन। उत्पादन स्थल र फिल्टर जाँच्नुहोस्।', empty274: 'मेसिन छैन।', nashi: 'छैन', noModel: '(मोडेल छैन)', qty: '{n} सेट', due: 'म्याद {d}', noDue: 'म्याद तोकिएको छैन', ng: 'NG फिर्ता', parts: 'पार्ट्स ', har: 'हार्नेस ', harNg: 'हार्नेस बाँकी ', scrap: 'बिग्रेको ', noNum: 'नम्बर छैन',
 soonMode: 'दर्ताको प्रकार छान्ने ठाउँ। बनाउँदैछ (No221・No222)।', soonProc: 'काम गरेको मिति र प्रक्रिया छान्ने ठाउँ। बनाउँदैछ (No221・No222)।', soonReg: 'जाँचेर दर्ता गर्ने ठाउँ। बनाउँदैछ (No221・No222)। अहिले दर्ता हुँदैन।', soonBh: 'सामान निकासी पछि बनाइन्छ। त्यतिन्जेल अहिलेको kintone चलाउनुहोस्।', making: 'बनाउँदैछ',
 worker: 'काम गर्ने', sel: 'छान्नुहोस्', workerH: 'लगइन गरेको व्यक्ति र 製造・検査 विभागका मानिस देखिन्छन्।', needWorker: 'काम गर्ने व्यक्ति छान्नुहोस्',
 time: 'कामको समय', tStart: 'सुरु', tCont: 'फेरि सुरु', tStop: 'रोक्नुहोस्', tReset: 'रिसेट', manSec: 'हातले राख्ने (सेकेन्ड)', manMin: 'हातले राख्ने (मिनेट)', manPh: 'जस्तै: {n}', apply: 'लागू', manNote: 'हातले राखेको समय। दर्ता गर्दा 「手動入力」 चिन्ह लाग्छ।', tNote: 'रोकेपछि फेरि थिचे, अघिल्लोमा थपिन्छ। स्क्रिन बन्द गरे पनि यो ट्याब्लेटमा रहन्छ।', needTime: 'समय नाप्नुहोस् वा हातले राख्नुहोस्', needNum: '० भन्दा ठूलो अंक राख्नुहोस्',
 resetT: 'समय ० मा फर्काउने?', resetGo: '० मा फर्काउनुहोस्', restT: 'अघिल्लो समय बाँकी छ', restP: 'त्यहीँबाट नाप्ने हो? "नचलाउने" छाने ० हुन्छ।', restNo: 'नचलाउने', restYes: 'जारी राख्नुहोस्',
 loading: 'लोड हुँदैछ…', searching: 'खोज्दैछ…', netErr: 'जडान भएन। नेटवर्क जाँचेर फेरि थिच्नुहोस्।', again: 'फेरि',
 loginT: 'लगइन', loginH: 'HALO कै कर्मचारी नम्बर र PIN।', expT: 'लगइन सकियो', expH: 'फेरि लगइन गरे त्यहीँबाट चलाउन सकिन्छ। छानेको उत्पादन र समय बाँकी छ।', emp: 'कर्मचारी नम्बर', pin: 'PIN', login: 'लगइन', toHalo: 'HALO मा फर्कनुहोस्', needLogin: 'कर्मचारी नम्बर र PIN राख्नुहोस्', locked: 'अहिले लक छ। करिब १५ मिनेटपछि फेरि प्रयास गर्नुहोस्।', backIn: 'फेरि लगइन भयो',
 noT: 'kintone स्क्रिन चलाउन मिल्दैन', noP: 'अहिले विकास गर्ने व्यक्तिले मात्र चलाउन सक्छन् (बनाउँदैछ)। साझेदार कम्पनीका मानिसले चलाउन मिल्दैन।', stopT: 'स्क्रिन खोल्न सकिएन',
},
};
let lang = 'ja';
try { const v = localStorage.getItem('sch_lang'); if (L[v]) lang = v; } catch (e) { /* 使えないときは日本語 */ }
document.documentElement.lang = lang;
const t = (k, p) => { const s = L[lang][k] ?? L.ja[k] ?? k; return p ? s.replace(/\{(\w+)\}/g, (m, x) => (p[x] != null ? p[x] : m)) : s; };

// ---------- 小さな道具 ----------
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 使えない端末 */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* 使えない端末 */ } },
};
const QR_ICON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M6.5 6.5h.01M17.5 6.5h.01M6.5 17.5h.01M14 14h3v3M21 14v.01M14 21h3M21 18v3"/></svg>';
function toast(msg) {
  const e = $('toast'); e.textContent = msg; e.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3200);
}
let busyN = 0;
async function busy(msg, fn) {
  busyN++; $('busyT').textContent = msg; $('busy').classList.add('on');
  try { return await fn(); } finally { busyN = Math.max(0, busyN - 1); if (!busyN) $('busy').classList.remove('on'); }
}
/** 確認の窓。acts＝[[言葉, 種類, 押したときの処理]…]。処理が false を返したら閉じない */
function modal(html, acts) {
  const m = document.createElement('div'); m.className = 'md'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  m.innerHTML = '<div>' + html + '<div class="ac">' + acts.map((a, i) => '<button class="btn ' + (a[1] || '') + '" data-i="' + i + '">' + esc(a[0]) + '</button>').join('') + '</div></div>';
  document.body.appendChild(m);
  m.querySelectorAll('.ac button').forEach((b) => { b.onclick = async () => { const f = acts[+b.dataset.i][2]; if (!f || (await f(m, b)) !== false) m.remove(); }; });
  const first = m.querySelector('input') || m.querySelector('.ac .p') || m.querySelector('.ac button'); if (first) first.focus();
  return m;
}
const goHalo = () => { location.href = './'; };

// ---------- ログインと通信 ----------
const S = { token: '', init: null, app: '91', step: 0, site: { '本社': true, '茨城工場': true }, worker: '', a: {}, t: {} };
const readSess = () => (store.get('sch_sess') || {}).token || '';

async function post(body) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 45000);
  let j;
  try { j = await (await fetch(API, { method: 'POST', body: JSON.stringify(body), signal: ctl.signal })).json(); } // Content-Type は付けない（HALO のほかの画面と同じ）
  catch (e) { throw new Error(t('netErr')); }
  finally { clearTimeout(tm); }
  if (!j.ok) throw new Error(j.error || t('netErr'));
  return j.data;
}
async function api(action, data) {
  for (let i = 0; ; i++) {
    const used = S.token;
    try { return await post({ action, token: used, ...data }); }
    catch (e) {
      if (e.message === 'MFG_NOT_ALLOWED') { stopPage(t('noT'), t('noP')); throw new Error(''); }
      if (e.message !== 'SESSION_EXPIRED' || i >= 3) throw e;
      // HALO の別の窓で入り直していたら、それを使う
      const now = readSess();
      if (now && now !== used) S.token = now; else await relogin(true);
    }
  }
}
let loginP = null;
/** その場でログインする。選んだ製品・時間・入れかけの条件は、画面を作り直さないので残る */
function relogin(expired) {
  if (loginP) return loginP;
  loginP = new Promise((ok) => {
    const old = (store.get('sch_sess') || {}).user || {};
    const go = async (m, b) => {
      const empId = m.querySelector('#lgE').value.trim(), pin = m.querySelector('#lgP').value.trim(), er = m.querySelector('.er');
      if (!empId || !pin) { er.textContent = t('needLogin'); return false; }
      b.disabled = true; er.textContent = '';
      try {
        const d = await post({ action: 'login', empId, pin });
        store.set('sch_sess', { token: d.token, user: d.user });
        S.token = d.token;
        if (S.init) { S.init = await post({ action: 'mfgInit', token: d.token }); draw(); } // 人が替わっても、作業者の候補を合わせる
        loginP = null; ok(); if (expired) toast(t('backIn'));
        return true;
      } catch (e) {
        if (e.message === 'MFG_NOT_ALLOWED') { stopPage(t('noT'), t('noP')); return true; }
        er.textContent = /LOCKED/.test(e.message) ? t('locked') : e.message;
        b.disabled = false; m.querySelector('#lgP').value = ''; m.querySelector('#lgP').focus();
        return false;
      }
    };
    const m = modal('<h3>' + esc(t(expired ? 'expT' : 'loginT')) + '</h3><div class="sm">' + esc(t(expired ? 'expH' : 'loginH')) + '</div>'
      + '<label class="f" for="lgE">' + esc(t('emp')) + '</label><input class="inp" id="lgE" inputmode="numeric" autocomplete="username" value="' + esc(old.id || '') + '">'
      + '<label class="f" for="lgP">' + esc(t('pin')) + '</label><input class="inp" id="lgP" type="password" inputmode="numeric" autocomplete="current-password"><div class="er" role="alert"></div>',
    [[t('toHalo'), '', () => { goHalo(); return false; }], [t('login'), 'p', go]]);
    m.style.zIndex = 65;
    if (old.id) m.querySelector('#lgP').focus();
    m.querySelectorAll('input').forEach((i) => { i.onkeydown = (e) => { if (e.key === 'Enter') m.querySelector('.ac .p').click(); }; });
  });
  return loginP;
}
/** この画面を使えないとき・開けなかったとき */
function stopPage(title, msg, retry) {
  S.stopped = true; closeScan(); busyN = 0; $('busy').classList.remove('on');
  document.querySelectorAll('.md').forEach((m) => m.remove()); loginP = null;
  $('app').innerHTML = '<div class="hd"><button data-a="halo">' + esc(t('back')) + '</button><b>kintone</b></div><div class="bd"><div class="bx c"><b style="font-size:18px">' + esc(title) + '</b><p>' + esc(msg) + '</p>'
    + (retry ? '<button class="btn p" data-a="retry">' + esc(t('again')) + '</button>' : '<button class="btn p" data-a="halo">' + esc(t('toHalo')) + '</button>') + '</div></div>';
}
const fail = (e) => { if (e.message) toast(e.message); };

// ---------- レコード → 画面で使う形 ----------
const val = (r, k) => (r[k] && r[k].value != null ? r[k].value : '');
const str = (r, k) => String(val(r, k)).trim();
/**
 * 工程の表を上から読んで、今の進み具合を決める（kintone の「工程・仕損 一括登録」の ngScan と同じ）。
 * 判定=NG の行は、戻し先の工程とそれより後の「済み」を取り消す
 */
function ngScan(rows, c) {
  const done = {}; let floor = 0, returned = false;
  (rows || []).forEach((row) => {
    const v = row.value || {}; let n = str(v, c.f.procName); n = c.alias[n] || n;
    const d = str(v, c.f.procDate); if (!n || !d) return;
    if (str(v, c.f.judge) === 'NG') {
      const b = Math.max(0, c.steps.indexOf(str(v, c.f.back)));
      c.steps.forEach((s, i) => { if (i >= b) delete done[s]; });
      floor = b; returned = true; return;
    }
    if (!done[n] || d > done[n]) done[n] = d;
    if (c.steps.indexOf(n) >= floor) returned = false;
  });
  return { done, floor, returned };
}
function toItem(app, r) {
  const c = S.init.kinds[app], f = c.f, sc = ngScan(val(r, f.proc) || [], c), fin = str(r, f.status) === S.init.completed;
  let last = -1; c.steps.forEach((s, i) => { if (sc.done[s]) last = i; });
  const pr = (val(r, f.parts) || []).map((x) => x.value || {}).filter((v) => app !== '91' || (!(val(v, f.partNoCount) || []).length && str(v, f.partModel)));
  const hr = f.harness ? (val(r, f.harness) || []).map((x) => x.value || {}).filter((v) => str(v, f.harnessModel)) : [];
  const filled = (v) => Object.keys(v || {}).some((k) => { const x = v[k] && v[k].value; return x && (!Array.isArray(x) || x.length); });
  return {
    id: +r.$id.value, model: str(r, f.model), name: str(r, f.name), unit: str(r, f.unit), qty: str(r, f.qty), site: str(r, f.site), due: str(r, f.due),
    dev: str(r, f.deviceNo), ord: str(r, f.orderNo), done: sc.done, ng: !fin && sc.returned, fin,
    nx: fin ? c.steps.length : Math.min(Math.max(last + 1, sc.floor), c.steps.length - 1), // 次にやる工程の番号
    parts: [pr.filter((v) => str(v, f.partOut) === '出庫').length, pr.length],
    har: [hr.filter((v) => str(v, f.harnessStatus) === S.init.completed).length, hr.length],
    scrap: (val(r, f.scrap) || []).filter((x) => filled(x.value)).length,
    raw: r, // 登録（No221・No222）で使う
  };
}

// ---------- 製品を探す ----------
const cfg = () => S.init.kinds[S.app];
const cur = () => S.a[S.app];
const newState = () => ({ rows: [{ k: 'model', v: '' }], done: false, show: false, items: null, sel: new Set(), ext: new Set(), unit: new Set(), stg: new Set(), q: '', qr: false });
async function fetchAll(app, req) {
  const out = []; let after = 0;
  for (;;) {
    const d = await api('mfgSearch', { app, ...req, after });
    out.push(...d.records.map((r) => toItem(app, r)));
    if (d.records.length < PAGE) return out;
    after = out[out.length - 1].id;
  }
}
const clearFilters = (a) => { a.unit.clear(); a.stg.clear(); };
/** 274：完了していない装置を全部（「完了も表示」なら完了も）＋検索やQRで足したもの */
async function loadAll(quiet) {
  const app = S.app, a = cur();
  await busy(t('loading'), async () => {
    const list = await fetchAll(app, { all: true, done: a.show });
    const have = new Set(list.map((r) => r.id)), more = [...a.ext].filter((i) => !have.has(i));
    for (let i = 0; i < more.length; i += 100) list.push(...await fetchAll(app, { ids: more.slice(i, i + 100) }));
    a.items = list.sort((x, y) => x.id - y.id); a.qr = false;
    const ids = new Set(a.items.map((r) => r.id)); a.sel.forEach((i) => { if (!ids.has(i)) a.sel.delete(i); });
  });
  draw(); if (!quiet) toast(t('cnt', { v: visible().length, n: a.items.length }));
}
async function find() {
  const app = S.app, a = cur(), rows = a.rows.map((r) => ({ k: r.k, v: r.v.trim() })).filter((r) => r.v);
  if (!rows.length) return toast(t('needCond'));
  if (rows.some((r) => r.k === 'id' && !/^\d+$/.test(r.v.normalize('NFKC')))) return toast(t('idNum'));
  const got = await busy(t('searching'), () => fetchAll(app, { rows, done: a.done }));
  if (cfg().loadAll) {
    // 見つけた装置を、今の一覧に足して選ぶ
    const wasQr = a.qr;
    const m = new Map((a.items || []).map((r) => [r.id, r])); got.forEach((r) => { m.set(r.id, r); a.ext.add(r.id); a.sel.add(r.id); });
    a.items = [...m.values()].sort((x, y) => x.id - y.id); a.qr = false;
    if (wasQr) await loadAll(true); else draw();
    toast(got.length ? t('foundPick', { n: got.length }) : t('none'));
    return undefined;
  }
  a.items = got; a.qr = false; clearFilters(a);
  // 号機で探すと件数が多いので、選んでいない状態で出す（今の一括登録と同じ）
  a.sel = new Set(rows.some((r) => r.k === 'unit') ? [] : got.map((r) => r.id));
  draw(); toast(got.length ? t('found', { n: got.length }) : t('none'));
  return undefined;
}

const stageKey = (r) => (r.fin ? 'done' : String(r.nx));
const stageName = (k, c) => (k === 'done' ? t('done') : t('wait', { s: c.steps[+k] }));
const unitKey = (r) => r.unit || '';
/** 表示の絞り込み。skip＝件数を数えるときに外す条件。QR で読んだときは絞り込まない */
function visible(skip) {
  const a = cur(), all = a.items || []; if (a.qr) return all;
  const words = a.q.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean), both = S.site['本社'] && S.site['茨城工場'];
  return all.filter((r) => {
    if (skip !== 'stg' && a.stg.size && !a.stg.has(stageKey(r))) return false;
    if (S.app === '91') return (r.site in S.site ? S.site[r.site] : both) && (skip === 'unit' || !a.unit.size || a.unit.has(unitKey(r)));
    const hay = [r.id, r.model, r.unit, r.name, r.dev, r.ord].join(' ').normalize('NFKC').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
/** 選んだもの。91 は表示していないものを外す、274 は隠れていても残す（今の一括登録と同じ） */
function picked() {
  if (S.app === 'bh') return [];
  const a = cur(); return (S.app === '91' ? visible() : a.items || []).filter((r) => a.sel.has(r.id));
}

// ---------- 画面を作る ----------
function card(r) {
  const c = cfg(), a = cur(), g = c.groups.find((x) => x.stages.includes(r.nx)), on = a.sel.has(r.id), is91 = S.app === '91';
  const main = is91 ? r.model || t('noModel') : r.name || r.model || t('noModel'), subn = is91 ? r.name : r.model !== main ? r.model : '';
  const y = today(), due = r.due ? (r.due.slice(0, 4) === y.slice(0, 4) ? r.due.slice(5) : r.due).replace(/-/g, '/') : '';
  const chip = (label, v, ngIfShort) => (v[1] ? '<span class="tg ' + (v[0] === v[1] ? 'ok' : ngIfShort ? 'ng' : '') + '">' + esc(label) + v[0] + '/' + v[1] + '</span>' : '');
  return '<label class="mc' + (on ? ' on' : '') + '" style="--c:' + (g ? g.color : '#4e8a65') + '"><div class="a"><input type="checkbox" data-a="pick" data-v="' + r.id + '"' + (on ? ' checked' : '') + '><b>' + esc(main) + '</b><span>' + esc(is91 ? (r.qty ? t('qty', { n: r.qty }) : '') : r.unit || '-') + '</span></div>'
    + (subn ? '<div class="pn">' + esc(subn) + '</div>' : '')
    + '<div class="b"><span>' + esc(['ID ' + r.id, r.dev, r.ord, is91 ? r.unit : ''].filter(Boolean).join('・')) + '</span><span class="' + (due && r.due < y && !r.fin ? 'late' : '') + '">' + esc(due ? t('due', { d: due }) : t('noDue')) + '</span></div>'
    + '<div><span class="dt">' + c.steps.map((s, i) => (i === r.nx ? '<i class="n">' + esc(t('wait', { s })) + '</i>' : '<i class="' + (r.done[s] ? 'd' : '') + '" title="' + esc(s + (r.done[s] ? ' ' + r.done[s] : '')) + '"></i>')).join('') + '</span>'
    + (r.ng ? '<span class="tg ng">' + esc(t('ng')) + '</span>' : '') + chip(t('parts'), r.parts) + chip(r.har[0] < r.har[1] ? t('harNg') : t('har'), r.har, true)
    + (r.scrap ? '<span class="tg ng">' + esc(t('scrap')) + r.scrap + '</span>' : '') + (!is91 && !r.dev && !r.ord ? '<span class="tg ng">' + esc(t('noNum')) + '</span>' : '') + '</div></label>';
}
const chipBtn = (k, v, label, n, on) => '<button data-a="flt" data-k="' + k + '" data-v="' + esc(v) + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + on + '">' + esc(label) + '<small>' + esc(t('ken', { n })) + '</small></button>';
function filters91() {
  const c = cfg(), a = cur(), all = a.items;
  const part = (k, keyOf, keys, nameOf) => { const base = visible(k); return '<div class="fb">' + keys.map((x) => { const n = base.filter((r) => keyOf(r) === x).length, on = a[k].has(x); return n || on ? chipBtn(k, x, nameOf(x), n, on) : ''; }).join('') + '</div>'; };
  const units = [...new Set(all.map(unitKey))].sort((x, y) => (x || '\uffff').localeCompare(y || '\uffff', 'ja', { numeric: true }));
  return '<div class="fl">' + esc(t('fUnit')) + '</div>' + part('unit', unitKey, units, (x) => x || t('noUnit'))
    + '<div class="fl">' + esc(t('fStep')) + '</div>' + part('stg', stageKey, c.steps.map((s, i) => String(i)).concat('done'), (x) => stageName(x, c))
    + (a.unit.size || a.stg.size ? '<div style="margin-top:8px"><button class="btn" data-a="clr">' + esc(t('clr')) + '</button></div>' : '');
}
function filters274() {
  const c = cfg(), a = cur(), base = visible('stg');
  return '<div class="fl">' + esc(t('fWait')) + '</div><div class="fb"><button data-a="clr" class="' + (a.stg.size ? '' : 'on') + '">' + esc(t('all')) + '</button>'
    + c.steps.map((s, i) => chipBtn('stg', String(i), stageName(String(i), c), base.filter((r) => stageKey(r) === String(i)).length, a.stg.has(String(i)))).join('') + '</div>';
}
const countText = () => t('cnt', { v: visible().length, n: cur().items.length }) + (S.app === '91' ? '' : t('cntP', { n: picked().length }));
function cardsHtml() {
  const c = cfg(), a = cur(), vis = visible();
  if (!vis.length) return '<div class="bx c sm">' + esc(t(S.app === '91' ? 'empty91' : 'empty274')) + '</div>';
  const gs = c.groups.map((g) => [g.key, g.color, vis.filter((r) => !r.fin && g.stages.includes(r.nx))]).concat([[t('done'), '#4e8a65', vis.filter((r) => r.fin)]]);
  const by = (x, y) => x.nx - y.nx || (x.due || '9999').localeCompare(y.due || '9999') || x.id - y.id; // 進み具合 → 納期 → 番号の順
  return '<div class="cols">' + gs.filter((g, i) => g[2].length || (!a.qr && i < gs.length - 1)).map((g) => '<section style="--c:' + g[1] + '"><h4><span>' + esc(g[0]) + '</span><span>' + g[2].length + '</span></h4>' + (g[2].sort(by).map(card).join('') || '<div class="sm">' + esc(t('nashi')) + '</div>') + '</section>').join('') + '</div>';
}
function step1() {
  const c = cfg(), a = cur(), is91 = S.app === '91';
  const kn = (k) => t(k === 'model' ? 'k.model' + S.app : 'k.' + k), ph = (k) => t(k === 'unit' ? 'p.unit' : k === 'id' ? 'p.id' : 'p.any');
  let h = '<button class="qr" data-a="scan">' + QR_ICON + esc(t('scan')) + '</button><div class="bx"><b>' + esc(t('s' + S.app)) + '</b><div class="sm" style="margin:4px 0 8px">' + esc(t('h' + S.app)) + '</div>'
    + a.rows.map((w, i) => '<div class="ln"><select class="inp" data-c="k" data-i="' + i + '" aria-label="' + esc(t('find')) + '">' + c.types.map((k) => '<option value="' + k + '"' + (w.k === k ? ' selected' : '') + '>' + esc(kn(k)) + '</option>').join('') + '</select><input class="inp g" data-c="v" data-i="' + i + '" value="' + esc(w.v) + '" placeholder="' + esc(ph(w.k)) + '" enterkeyhint="search"' + (w.k === 'id' ? ' inputmode="numeric"' : '') + '><button class="btn" data-a="del" data-v="' + i + '">' + esc(t('del')) + '</button></div>').join('')
    + '<div class="ln"><button class="btn" data-a="add">' + esc(t('add')) + '</button><label class="ck"><input type="checkbox" data-a="incDone"' + (a.done ? ' checked' : '') + '>' + esc(t('incDone')) + '</label><span class="sp"></span><button class="btn p" data-a="find">' + esc(t(is91 ? 'find' : 'findPick')) + '</button></div></div>';
  if (!a.items) return h + '<div class="bx c sm">' + (is91 ? esc(t('start')) : '<button class="btn" data-a="reload">' + esc(t('reload')) + '</button>') + '</div>';
  const vis = visible(), all = '<label class="ck"><input type="checkbox" id="allSel" data-a="all"' + (vis.length && vis.every((r) => a.sel.has(r.id)) ? ' checked' : '') + '>' + esc(t(is91 ? 'allSel' : 'allVis')) + '</label>';
  h += '<div class="bx"><div class="ln"><b>' + esc(t(a.qr ? 'rqr' : 'r' + S.app)) + '</b><span class="sm" id="cnt">' + esc(countText()) + '</span><span class="sp"></span>'
    + (is91 && !a.qr ? Object.keys(S.site).map((s) => '<label class="ck"><input type="checkbox" data-a="site" data-v="' + s + '"' + (S.site[s] ? ' checked' : '') + '>' + s + '</label>').join('') : '') + (is91 ? all : '')
    + (!is91 && a.qr ? '<button class="btn" data-a="reload">' + esc(t('allDev')) + '</button>' : '') + '</div>';
  if (!a.qr) {
    h += '<div id="flt">' + (is91 ? (a.items.length ? filters91() : '') : filters274()) + '</div>';
    if (!is91) h += '<div class="ln" style="margin-top:10px"><input class="inp g" id="q" placeholder="' + esc(t('q')) + '" aria-label="' + esc(t('q')) + '" value="' + esc(a.q) + '"></div><div class="ln"><label class="ck"><input type="checkbox" data-a="showDone"' + (a.show ? ' checked' : '') + '>' + esc(t('showDone')) + '</label><button class="btn" data-a="reload">' + esc(t('reload')) + '</button><span class="sp"></span>' + all + '</div>';
  }
  return h + '</div><div id="cards">' + cardsHtml() + '</div>';
}
const soon = (title, x) => '<div class="bx"><b>' + esc(title) + '</b> <span class="tg">' + esc(t('making')) + '</span><div class="sm" style="margin-top:6px">' + esc(x) + '</div></div>';
function step3() {
  const names = [...new Set([S.init.me.name, ...S.init.workers].filter(Boolean))]; // ログインした人を先頭に
  return '<div class="bx"><label for="wk"><b>' + esc(t('worker')) + '</b></label><select class="inp" id="wk" style="width:100%;margin-top:8px"><option value="">' + esc(t('sel')) + '</option>' + names.map((n) => '<option' + (S.worker === n ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select><div class="sm" style="margin-top:6px">' + esc(t('workerH')) + '</div></div>';
}

// ---------- 作業時間 ----------
// 形は { acc: たまったミリ秒, on: 計り始めた時刻（止まっていれば 0）, man: 手で入れたか }。変わるたびに端末に残す
const tKey = (app) => 'kin_timer:' + app;
const tm = () => S.t[S.app] || (S.t[S.app] = { acc: 0, on: 0, man: false });
const secs = (x) => Math.max(0, Math.floor((x.acc + (x.on ? Date.now() - x.on : 0)) / 1000));
const hms = (s) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(pad).join(':');
const saveT = () => { const x = tm(); if (x.acc || x.on) store.set(tKey(S.app), x); else store.del(tKey(S.app)); };
let tick = 0;
function step4() {
  const x = tm(), s = secs(x), min = cfg().manualUnit === 'min';
  return '<div class="bx"><b>' + esc(t('time')) + '</b><div class="tmr" id="tmr" role="timer">' + hms(s) + '</div><div class="ln" style="justify-content:center">'
    + '<button class="btn p big" data-a="tStart"' + (x.on ? ' disabled' : '') + '>' + esc(t(s ? 'tCont' : 'tStart')) + '</button><button class="btn r big" data-a="tStop"' + (x.on ? '' : ' disabled') + '>' + esc(t('tStop')) + '</button><button class="btn" style="min-height:58px" data-a="tReset"' + (s || x.on ? '' : ' disabled') + '>' + esc(t('tReset')) + '</button></div>'
    + '<div class="fl" style="margin-top:18px">' + esc(t(min ? 'manMin' : 'manSec')) + '</div><div class="ln"><input class="inp g" id="man" type="number" min="0" step="1" inputmode="numeric" placeholder="' + esc(t('manPh', { n: min ? 10 : 600 })) + '"><button class="btn" data-a="man">' + esc(t('apply')) + '</button></div>'
    + (x.man ? '<div class="sm" style="margin-top:6px">' + esc(t('manNote')) + '</div>' : '') + '<div class="sm" style="margin-top:10px">' + esc(t('tNote')) + '</div></div>';
}
/** 時間計測に来たとき、前の時間が残っていたら聞く（端末に残っている分。この画面で計っている途中なら聞かない） */
function askSaved() {
  const x = tm(), old = store.get(tKey(S.app));
  if (S.asked[S.app] || x.acc || x.on || !old || !(old.acc > 0 || old.on > 0)) { S.asked[S.app] = true; return; }
  const app = S.app, o = { acc: Math.max(0, +old.acc || 0), on: +old.on || 0, man: !!old.man };
  modal('<h3>' + esc(t('restT')) + '</h3><p style="font-size:22px;font-weight:700">' + hms(secs(o)) + '</p><div class="sm">' + esc(t('restP')) + '</div>', [
    [t('restNo'), '', () => { S.asked[app] = true; store.del(tKey(app)); draw(true); }],
    [t('restYes'), 'p', () => { S.asked[app] = true; S.t[app] = o; draw(true); }]]);
}

const NAMES = () => ({ 91: S.init.kinds[91].name, 274: S.init.kinds[274].name, bh: t('bh') });
function draw(keep) {
  if (S.stopped) return;
  clearInterval(tick);
  const old = $('bd'), top = keep && old ? old.scrollTop : 0, bh = S.app === 'bh', n = NAMES();
  let b = '<div class="sgm" role="tablist">' + ['91', '274', 'bh'].map((k) => '<button role="tab" aria-selected="' + (S.app === k) + '" data-a="app" data-v="' + k + '" class="' + (S.app === k ? 'on' : '') + '">' + esc(n[k]).replace('（', '<wbr>（') + '</button>').join('') + '</div>';
  if (bh) b += soon(t('bh'), t('soonBh'));
  else {
    const st = t('steps').split('|');
    b += '<div class="stp">' + st.map((x, i) => '<span class="' + (i === S.step ? 'on' : i < S.step ? 'ok' : '') + '">' + (i + 1) + '<em> ' + esc(x) + '</em></span>').join('') + '</div>';
    b += [step1, () => soon(st[1], t('soonMode')), () => step3() + soon(st[2], t('soonProc')), step4, () => soon(st[4], t('soonReg'))][S.step]();
  }
  $('app').innerHTML = '<div class="hd"><button data-a="halo">' + esc(t('back')) + '</button><b>kintone</b><span style="font-size:13px">' + esc(S.init.me.name) + '</span></div><div class="bd" id="bd">' + b + '</div>'
    + (bh ? '' : '<div class="ft"><span class="grow" id="pk"></span>' + (S.step ? '<button class="btn" data-a="prev">' + esc(t('prev')) + '</button>' : '') + (S.step < 4 ? '<button class="btn p" id="nx" style="min-width:120px" data-a="next">' + esc(t('next')) + '</button>' : '') + '</div>');
  $('bd').scrollTop = top;
  footer();
  if (!bh && S.step === 3 && tm().on) tick = setInterval(() => { const e = $('tmr'); if (e) e.textContent = hms(secs(tm())); }, 250);
}
function footer() {
  const p = $('pk'); if (!p) return;
  const n = picked().length; p.innerHTML = n ? esc(t('picked', { n })) : '<span class="sm">' + esc(t('pickFirst')) + '</span>';
  if ($('nx')) $('nx').disabled = !n;
}
/** 絞り込みの文字を打っている間は、入力欄を作り直さない（日本語の変換が切れるため） */
function drawList() {
  const a = cur(); if (!$('cards')) return;
  if ($('flt')) $('flt').innerHTML = S.app === '91' ? (a.items.length ? filters91() : '') : filters274();
  $('cards').innerHTML = cardsHtml(); syncSel();
}
function syncSel() {
  const a = cur(), vis = visible(); $('cnt').textContent = countText();
  if ($('allSel')) $('allSel').checked = !!vis.length && vis.every((r) => a.sel.has(r.id));
  footer();
}

// ---------- QR ----------
let scan = null;
function loadQr() {
  if (window.jsQR) return Promise.resolve();
  return new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'jsQR.js'; s.onload = () => (window.jsQR ? ok() : ng(new Error(t('qrLib')))); s.onerror = () => { s.remove(); ng(new Error(t('qrLib'))); }; document.head.appendChild(s); });
}
function camMessage(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return t('camDeny');
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return t('camNone');
  if (n === 'NotReadableError') return t('camBusy');
  return n === 'Error' && e.message ? e.message : t('camFail');
}
function closeScan() {
  if (!scan) return;
  clearTimeout(scan.timer); if (scan.stream) scan.stream.getTracks().forEach((x) => x.stop());
  scan.el.remove(); scan = null;
}
async function openScan() {
  if (scan) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast(t('camOld')); return; }
  const el = document.createElement('div'); el.className = 'scan'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = '<div class="t">' + esc(t('scanT')) + '</div><div class="v"><video playsinline muted></video><i></i></div><div class="m" role="status">' + esc(t('scanOn')) + '</div><button class="btn">' + esc(t('scanStop')) + '</button>';
  document.body.appendChild(el);
  const me = scan = { el, stream: null, timer: 0 }, video = el.querySelector('video'), msg = el.querySelector('.m');
  el.querySelector('button').onclick = closeScan;
  try {
    const [, stream] = await Promise.all([loadQr(), navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false }).then((s) => { me.stream = s; return s; })]);
    if (scan !== me) { stream.getTracks().forEach((x) => x.stop()); return; } // 待っている間に閉じた
    video.srcObject = stream; await video.play(); msg.textContent = '';
  } catch (e) {
    if (me.stream) me.stream.getTracks().forEach((x) => x.stop());
    msg.textContent = camMessage(e); return;
  }
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  const look = () => {
    if (scan !== me) return;
    if (video.readyState >= 2 && video.videoWidth) {
      const k = Math.min(1, 640 / video.videoWidth); cv.width = Math.round(video.videoWidth * k); cv.height = Math.round(video.videoHeight * k);
      cx.drawImage(video, 0, 0, cv.width, cv.height);
      const got = window.jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
      if (got && got.data) { closeScan(); readQr(got.data).catch(fail); return; }
    }
    me.timer = setTimeout(look, 150);
  };
  look();
}
/** 読んだ中身。レコードのアドレスなら、91 か 274 かを見分けて開く。ただの文字なら、検索の値に入れて探す（今の一括登録と同じ） */
async function readQr(text) {
  const s = String(text).trim(), m = /^https?:\/\/([^/]+)\/k\/(?:m\/)?(\d+)\/show[^#]*#record=(\d+)/.exec(s);
  if (!m) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(s) || s.length > 100 || S.app === 'bh') { toast(t('qrOther')); return; }
    const k = cur().rows[0].k; // 前にレコード番号で探したあとでも、文字なら型式で探す
    cur().rows = [{ k: k === 'id' && !/^\d+$/.test(s) ? 'model' : k, v: s }]; S.step = 0; draw(); await find(); return;
  }
  const app = m[1].toLowerCase() === S.init.qr.host.toLowerCase() ? S.init.qr.apps[m[2]] : null, id = +m[3];
  if (!app) { toast(t('qrOther')); return; }
  const r = (await busy(t('loading'), () => fetchAll(app, { ids: [id] })))[0];
  if (!r) { toast(t('qrNone', { n: id })); return; }
  const open = () => {
    S.app = app; S.step = 0; store.set('kin_app', app);
    const a = cur(); a.rows = [{ k: 'id', v: String(id) }]; a.q = ''; clearFilters(a);
    a.items = [r]; a.ext.add(id); a.sel = new Set([id]); a.qr = true; draw(); toast(t('qrOk'));
  };
  if (!r.fin) { open(); return; }
  modal('<h3>' + esc(t('doneT')) + '</h3><p>' + esc(t('doneP', { m: r.model || r.name, n: id })) + '</p>', [[t('cancel'), ''], [t('open'), 'p', open]]);
}

// ---------- 押したときの処理 ----------
const flip = (set, v) => { if (set.has(v)) set.delete(v); else set.add(v); };
const ACT = {
  halo: goHalo, retry: () => location.reload(), scan: openScan, find,
  async app(v) { if (S.app === v) return; S.app = v; S.step = 0; store.set('kin_app', v); draw(); if (v !== 'bh' && cfg().loadAll && !cur().items) await loadAll(true); },
  add() { cur().rows.push({ k: 'model', v: '' }); draw(true); },
  del(v) { const w = cur().rows; w.splice(+v, 1); if (!w.length) w.push({ k: 'model', v: '' }); draw(true); },
  incDone(v, el) { cur().done = el.checked; },
  async showDone(v, el) { const a = cur(); a.show = el.checked; try { await loadAll(true); } catch (e) { a.show = !a.show; draw(true); throw e; } },
  reload: () => loadAll(false),
  site(v, el) { S.site[v] = el.checked; store.set('kin_sites', S.site); drawList(); },
  flt(v, el) { flip(cur()[el.dataset.k], v); drawList(); },
  clr() { clearFilters(cur()); drawList(); },
  pick(v, el) { const s = cur().sel; if (el.checked) s.add(+v); else s.delete(+v); el.closest('.mc').classList.toggle('on', el.checked); syncSel(); },
  all(v, el) { const s = cur().sel; visible().forEach((r) => (el.checked ? s.add(r.id) : s.delete(r.id))); drawList(); },
  prev() { S.step--; draw(); },
  next() {
    if (!picked().length) return toast(t('pickFirst'));
    if (S.step === 2 && !S.worker) return toast(t('needWorker'));
    if (S.step === 3 && secs(tm()) <= 0) return toast(t('needTime'));
    S.step++; draw(); if (S.step === 3) askSaved();
    return undefined;
  },
  tStart() { const x = tm(); if (x.on) return; x.on = Date.now(); saveT(); draw(true); },
  tStop() { const x = tm(); if (!x.on) return; x.acc += Date.now() - x.on; x.on = 0; saveT(); draw(true); },
  tReset() { modal('<h3>' + esc(t('resetT')) + '</h3>', [[t('cancel'), ''], [t('resetGo'), 'p', () => { S.t[S.app] = { acc: 0, on: 0, man: false }; saveT(); draw(true); }]]); },
  man() { const n = Math.floor(+$('man').value); if (!(n > 0)) return toast(t('needNum')); S.t[S.app] = { acc: n * (cfg().manualUnit === 'min' ? 60 : 1) * 1000, on: 0, man: true }; saveT(); draw(true); return undefined; },
};
// チェックの印は change で、ほかのボタンは click で受ける
const run = (el) => { try { const p = ACT[el.dataset.a](el.dataset.v, el); if (p && p.catch) p.catch(fail); } catch (e) { fail(e); } };
$('app').addEventListener('click', (e) => { const el = e.target.closest('[data-a]'); if (el && el.type !== 'checkbox' && !el.disabled) run(el); });
$('app').addEventListener('change', (e) => {
  const el = e.target;
  if (el.type === 'checkbox' && el.dataset.a) run(el);
  else if (el.dataset.c === 'k') { cur().rows[+el.dataset.i].k = el.value; draw(true); }
  else if (el.id === 'wk') S.worker = el.value;
});
$('app').addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.c === 'v') cur().rows[+el.dataset.i].v = el.value;
  else if (el.id === 'q') { cur().q = el.value; drawList(); }
});
$('app').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  if (e.target.dataset.c === 'v') { e.target.blur(); find().catch(fail); }
  if (e.target.id === 'man') ACT.man();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && scan) closeScan(); });
// 画面を離れたら、カメラを止める
document.addEventListener('visibilitychange', () => { if (document.hidden) closeScan(); });

// ---------- 始まり ----------
(async function start() {
  S.asked = {};
  S.a = { 91: newState(), 274: newState() };
  const site = store.get('kin_sites'); if (site) for (const k of Object.keys(S.site)) if (typeof site[k] === 'boolean') S.site[k] = site[k];
  const app = store.get('kin_app'); if (['91', '274', 'bh'].includes(app)) S.app = app;
  S.token = readSess();
  try {
    if (!S.token) await relogin(false);
    S.init = await busy(t('loading'), () => api('mfgInit'));
  } catch (e) { if (!S.stopped) stopPage(t('stopT'), e.message, true); return; }
  draw();
  if (S.app !== 'bh' && cfg().loadAll) loadAll(true).catch(fail);
})();
})();

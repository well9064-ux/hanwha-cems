한화 CEMS 리모트 앱 — 정적 프로토타입 (1차 + 2차 고도화 1단계, 2026-12-08)

[구성]
- index.html        : 2차 고도화 화면 목록 (1280×1024 패널 PC 기준) — 시작 페이지
- V2*.html          : 2차 고도화 화면 (ECA 관리 · History · System Configuration · Information)
- Main.html         : 1차 사업 화면 목록 (1920×1080)
- SignIn.html 등     : 1차 사업 화면·모달
  (모든 화면은 브라우저 창 크기에 맞춰 자동 축소/확대)
- app.css           : 공통 스타일
- assets/           : 로고·아이콘·한화고딕 폰트

[로컬에서 보기]
압축을 풀고 index.html을 브라우저로 열면 됩니다.
(폰트가 안 보이면 폴더에서 `python -m http.server` 실행 후 http://localhost:8000 접속)

[외부 공개 배포 예시]
1) Netlify Drop : https://app.netlify.com/drop 에 압축 푼 폴더를 끌어다 놓기 → 즉시 공개 URL 발급
2) GitHub Pages : 새 저장소에 폴더 내용 업로드 → Settings › Pages › Branch: main / root → 저장
3) 사내 웹서버  : 폴더 전체를 웹 루트(예: /var/www/cems-proto/)에 복사

[참고]
- 데이터 값은 모두 예시값이며 실제 장비와 연결되지 않습니다.
- 버튼 중 이동할 화면이 정의된 것만 동작합니다 (사이드바, 탭, 모달 열기/닫기, 로그인/로그아웃 등).
- 한화고딕 폰트 파일이 포함되어 있으니, 외부 공개 전 폰트의 웹 배포 라이선스를 확인하세요.

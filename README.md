# ResearchBasedApp — MoveKit

MoveKit은 모바일 백업 ZIP을 암호화해 다른 기기로 전달하고, 수신한 파일의 SHA-256 값을 비교해 전송 전후 동일성을 확인하는 웹 앱입니다.

## 주요 기능

- ZIP 파일 선택 및 20 MiB 크기 제한
- 브라우저에서 AES-GCM 암호화 및 PBKDF2 키 파생
- 12자리 전송 코드 발급
- 전송 코드 발급 후 30분 동안 다운로드 허용
- 전송 전후 SHA-256 비교
- 암호화된 파일을 임시 저장소에 보관
- 데스크톱 사이드바 접기 및 모바일 슬라이드 메뉴

## Vercel 배포

이 저장소는 Vercel에서 바로 배포할 수 있도록 정적 페이지와 Vercel Functions로 구성되어 있습니다.

### 1. Vercel 프로젝트 생성

1. Vercel에서 **Add New → Project**를 선택합니다.
2. GitHub 저장소 ydv721/ResearchBasedApp을 Import합니다.
3. Framework Preset은 **Other**로 설정합니다.
4. Root Directory는 저장소 루트(.)로 둡니다.
5. Build Command와 Output Directory는 별도 지정하지 않습니다.
6. Install Command는 기본값을 사용합니다.

vercel.json이 / 요청을 /app/index.html로 연결하며, api/ 아래의 파일은 Vercel Functions로 실행됩니다.

### 2. Private Blob 저장소 연결

파일 전송은 Vercel Function의 요청 크기 제한을 피하기 위해 브라우저에서 Vercel Blob으로 직접 업로드·다운로드합니다. 서버는 파일 내용을 전달하지 않고, 특정 파일에만 유효한 서명 URL을 발급합니다.

1. Vercel 프로젝트의 **Storage** 탭을 엽니다.
2. **Create Storage → Blob**을 선택합니다.
3. Access는 반드시 **Private**로 설정합니다.
4. 생성한 Blob Store의 **Projects** 탭에서 MoveKit 프로젝트를 연결합니다.
5. Production과 Preview 환경을 연결합니다.

프로젝트에 Blob Store를 연결하면 Vercel이 BLOB_STORE_ID와 VERCEL_OIDC_TOKEN을 자동으로 제공합니다. 이 값은 GitHub 코드에 입력하지 않습니다.

### 3. 배포

Blob Store 연결 후 Vercel에서 Deploy를 실행하거나 GitHub의 main 브랜치에 변경 사항을 Push하면 됩니다.

배포 후 다음을 확인합니다.

- / 접속 시 MoveKit 화면이 표시되는지
- 백업 보내기에서 ZIP 암호화 및 전송 코드 발급이 되는지
- 다른 브라우저에서 전송 코드를 입력해 복호화되는지
- 전송 전후 SHA-256 값이 일치하는지

### 저장소 동작 및 제한

- ZIP 최대 크기: 20 MiB
- 암호화 파일 최대 크기: 21 MiB
- 업로드 서명 URL 유효기간: 10분
- 파일 다운로드 가능 시간: 업로드 완료 시점부터 30분
- 파일은 Private Blob에 저장되며, 브라우저에는 작업에 필요한 개별 서명 URL만 전달됩니다.
- 만료된 코드는 접근이 거부되고, 해당 코드가 다시 조회되면 저장 파일 삭제를 시도합니다. 업로드 후 사용되지 않은 파일은 Blob의 1일 TTL 정리 대상입니다.
- SHA-256은 전송 전후 파일 동일성을 확인하며 악성 여부를 판정하지 않습니다.
- 앱은 Android 보호 영역에 접근하거나 권한 제한을 우회하지 않습니다.

Blob Store를 연결하지 않으면 화면은 열리지만 파일 전송 API가 storage-unavailable 오류를 반환합니다.

## 로컬 검증

필요 환경: Node.js 22 이상.

    npm install
    npm test

## Cloudflare Worker 이전 구성

worker/index.js, scripts/build.sh, wrangler.toml.example은 이전 Cloudflare Worker 구현을 참고용으로 보존한 파일입니다. 현재 app/index.html은 Vercel Functions와 Vercel Blob API를 사용하므로, 이 파일들을 그대로 Wrangler로 배포하면 전송 API가 호환되지 않습니다. 현재 배포 대상은 Vercel입니다.

## 프로젝트 파일

- app/index.html: 화면, AES-GCM 암호화·복호화, SHA-256 검증
- api/transfers.js: 전송 코드 및 업로드 서명 URL 발급
- api/transfers/[code].js: 업로드 완료 확인, 만료 확인, 다운로드 서명 URL 발급
- vercel.json: 시작 페이지 및 보안 헤더 설정
- scripts/validate-vercel.mjs: Vercel 배포 전 정적 검증
- worker/index.js: 기존 Cloudflare Worker API
- scripts/build.sh: Cloudflare Worker 빌드

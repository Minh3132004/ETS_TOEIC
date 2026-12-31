## Tóm tắt thay đổi
- Mục tiêu PR:
- Các module/feature bị ảnh hưởng:

## Checklist bắt buộc trước khi merge
- [ ] Không hardcode IP, domain, mật khẩu, hoặc secret vào mã nguồn.
- [ ] Backend tests pass (`mvn -B clean test`).
- [ ] Frontend lint, unit tests & production build pass (`npm run lint && npm run test && npm run build`).
- [ ] Nếu có Flyway migration mới: chỉ thêm file `V<N+1>__*.sql`, **không sửa file đã chạy lên production**.
- [ ] Nếu có thay đổi UI/Motion: tuân thủ chuẩn Phation (`MOTION` tokens + `useReducedMotion()`).
- [ ] Không để file Frontend page/component mới vượt quá 400 dòng.

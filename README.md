# Đinh Lê Quỳnh Phương — Portfolio

Website portfolio cá nhân của Đinh Lê Quỳnh Phương, giới thiệu các dự án, công bố khoa học, kinh nghiệm, giải thưởng, học vấn và hoạt động.

Personal portfolio for Đinh Lê Quỳnh Phương, featuring selected projects, publications, experience, awards, education, and activities.

## Tính năng / Features

- Nội dung tiếng Việt và tiếng Anh, chuyển đổi trực tiếp trên trang.
- Giao diện responsive, chế độ sáng/tối và hiệu ứng tôn trọng cài đặt giảm chuyển động của hệ điều hành.
- Bộ lọc dự án và kinh nghiệm, trang chi tiết dự án, cùng thư viện ảnh có chế độ phóng to.
- Website tĩnh, không cần bước build hay framework.

- Vietnamese and English content with an in-page language switch.
- Responsive layout, light and dark themes, and motion effects that respect the operating system's reduced-motion setting.
- Project and experience filters, project detail views, and an image gallery with a lightbox.
- Static site with no build step or framework required.

## Cấu trúc / Structure

```text
.
├── index.html        # Trang portfolio / Portfolio page
└── images/           # Ảnh, ảnh dự án và logo / Photos, project images, and logos
```

## Chạy trên máy / Run locally

Không cần cài dependency. Có thể mở `index.html` trực tiếp trong trình duyệt. Trên Windows, nếu đã cài Python, chạy static server từ thư mục dự án:

```powershell
py -m http.server 8000
```

Mở `http://localhost:8000`.

No dependencies are required. Open `index.html` in a browser, or serve the project directory with any static file server.

## Deploy / Triển khai

Repository này dùng GitHub Pages. Để xuất bản, cấu hình **Settings → Pages → Deploy from a branch**, chọn nhánh `main` và thư mục `/(root)`, rồi push các thay đổi lên `main`.

This repository is hosted with GitHub Pages. In **Settings → Pages → Deploy from a branch**, choose `main` and `/(root)`, then push changes to `main`.

Website: [quynhphuong1209.github.io](https://quynhphuong1209.github.io/)

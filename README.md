<p align="center"><a href="README.md">English</a> | <a href="README.id.md">Bahasa Indonesia</a></p>

<p align="center">
  <img src="docs/logo.png" alt="SiapUjian logo" width="140">
</p>

# SiapUjian — Online School Examinations (Free)

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="MIT License"></a>
</p>

<p align="center">
  <a href="https://github.com/andrian219/SiapUjian/archive/refs/heads/main.zip"><img src="https://img.shields.io/badge/Download_Package-ZIP-1DB954?style=for-the-badge" alt="Download the SiapUjian package" height="40"></a>
</p>

SiapUjian is an online examination application for schools. **Live application: https://exam.riellabs.web.id/** — many schools can use it, each teacher registers independently, students enter with a Teacher Code and a Personal Exam Code, and the interface is available in formal Indonesian and English with a built-in Help guide. Teachers can create examinations, students take them through a mobile phone or laptop using a personal code, multiple-choice scores are calculated automatically, and score summaries can be downloaded in Excel format. It all runs free of charge using your own Google account, without a paid server.

**Key Features**

- Multiple-choice, essay, or mixed questions; the number of questions, subject, and duration are set by the teacher
- Guided essays are graded automatically; per-question weights and class rankings are available
- Students sign in with a random personal code created anew for each examination and usable only once
- Anti-cheating: leaving the page once triggers a warning; twice causes the examination to lock and submit automatically
- Import student data from Excel/CSV; questions can be typed, imported from Excel, or uploaded as a Word file
- Questions with images are supported; mixed Arabic–Latin questions display correctly
- Complete score summaries with Excel download

**Requirements**

1. A Google account (for Apps Script and Spreadsheet)
2. A place to display one HTML file (this guide uses GitHub Pages, free of charge)

Package contents: `index.html` (the website), `Code.gs` (the backend), `Daftar_Siswa_Contoh.csv` and `Soal_Matematika_Contoh.xlsx` (example import formats).

---

## Part A — Installing the Backend (Google Apps Script)

Estimated time: 10 minutes. Done only once.

1. Open [drive.google.com](https://drive.google.com), then create a **new Spreadsheet** (New button > Google Spreadsheet). Give it a name, for example `Database SiapUjian`. This Spreadsheet will store all of your data.
2. In that Spreadsheet, click the **Extensions > Apps Script** menu. The editor tab will open. (If an error message appears, make sure the browser is signed in to only one Google account.)
3. In the editor, click the `Code.gs` file in the left panel. Click the code area, press **Ctrl+A**, then **Delete** to empty it.
4. Open the `Code.gs` file from this package (with Notepad), press **Ctrl+A**, then **Ctrl+C**. Return to the editor, press **Ctrl+V**, then **Ctrl+S** to save.
5. **Set the teacher password:** in the editor's left panel, click the gear icon **Project Settings**, scroll to the **Script properties** section, then click **Add script property**. Fill the Property column with `GURU_PASSWORD` and the Value column with a password of your choice. Click **Save script properties**.
6. **Drive access permission** (so questions with images can be uploaded): return to the code editor, in the function list at the top select **`otorisasiDrive`**, click **Run**, then allow the requested access.
7. **Publish:** click the **Deploy** button at the top right > **New deployment** > click the gear icon beside "Select type" > select **Web app**. Fill in:
   - Description: `SiapUjian`
   - Execute as: **Me**
   - Who has access: **Anyone**

   Click **Deploy**. When Google asks for permission: select your account; if a warning "Google hasn't verified this app" appears, click **Advanced** > **Go to SiapUjian (unsafe)** — this is safe because the application is your own creation — then click **Allow**.
8. After it succeeds, a **web app URL** will appear (a long address beginning `https://script.google.com/macros/s/...`). **Copy and save this address** for use in Part B.

## Part B — Installing the Website

1. Open the `index.html` file from this package with a text editor (Notepad / TextEdit / VS Code).
2. Press **Ctrl+F**, find the text `TEMPEL_ALAMAT_WEB_APP_KAMU_DI_SINI`, then replace that text with the web app URL from Part A step 8. Save the file. (If this step is skipped, the website will display a warning that it is not yet connected.)
3. Display the website through GitHub Pages (free of charge):
   - Create an account at [github.com](https://github.com) if you do not already have one.
   - Create a **new repository**: give it a name, for example `siapujian`, select **Public**, then click Create repository.
   - On the repository page, click **uploading an existing file**, select that `index.html` file, then click **Commit changes**.
   - Open **Settings > Pages**. In the Source section, select **Deploy from a branch**, Branch: **main**, folder **/ (root)**, then **Save**.
   - Wait about 1 minute. Your website address will appear on that page, in the form: `https://username.github.io/siapujian/`

   *Note: the repository is indeed public, and that is safe — inside `index.html` there is no password and no student data. The teacher password is stored in your Apps Script, and all data is stored in your own Spreadsheet.*

   Alternatives to GitHub: the same file can be uploaded to Cloudflare Pages or Netlify Drop.

## Part C — First Use

1. Open your website address.
2. Click **Sign in as Teacher**, then enter the password from Part A step 5.
3. In the **Settings** menu, enter your school name. You can also change the teacher password there.
4. Add student data (typed directly or imported from Excel/CSV — the format: NIS, Name, Class; see the example in `Daftar_Siswa_Contoh.csv`).
5. Create an examination, add questions (typed directly, imported from Excel, or uploaded as a Word file — an example format is available in `Soal_Matematika_Contoh.xlsx`), then share the participant codes with students. The examination is then ready to use.

## Important Notes

- **One copy for one school.** Each teacher installs their own copy following this guide, so each school's data is stored in its own Google account and does not get mixed.
- All data is stored in the Spreadsheet you created in Part A — the Siswa, Ujian, Soal, and Peserta sheets are created automatically. Question images are stored in a Drive folder named **SiapUjian Gambar Soal**.
- A participant code can be used to sign in only **once**. A student who leaves or is locked out can sign in again only after being **Reset** by the teacher from the Summary page.
- If a `Code.gs` file update appears later, paste the code again, then republish by: **Deploy > Manage deployments > pencil icon > Version: New version > Deploy**. The web app address does not change, so `index.html` does not need to be changed.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for full details.

## Support

<p align="center"><a href="https://trakteer.id/riel283"><img src="https://img.shields.io/badge/Support_on-Trakteer-BF1E2E?style=for-the-badge" alt="Support on Trakteer" height="40"></a></p>

using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace JiBuZhuLauncher
{
    static class Program
    {
        private const int BasePort = 45821;
        private static byte[] _htmlBytes;
        private static HttpListener _listener;
        private static volatile bool _running = true;

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool createdNew;
            using (Mutex mutex = new Mutex(true, "JiBuZhu_Desktop_App_SingleInstance_v1", out createdNew))
            {
                if (!createdNew)
                {
                    // 已有執行中的實體，直接開啟視窗連向既有本機服務
                    LaunchBrowserApp("http://127.0.0.1:" + BasePort + "/", false);
                    return;
                }

                _htmlBytes = LoadEmbeddedHtml();
                if (_htmlBytes == null || _htmlBytes.Length == 0)
                {
                    MessageBox.Show("找不到內嵌的應用程式資源，請重新建置記不註.exe。", "記不註", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return;
                }

                int port = StartLocalServer();
                if (port <= 0)
                {
                    MessageBox.Show("無法啟動本機顯示服務（連接埠被佔用）。", "記不註", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return;
                }

                string url = "http://127.0.0.1:" + port + "/";
                Process browserProc = LaunchBrowserApp(url, true);

                if (browserProc != null)
                {
                    try
                    {
                        browserProc.WaitForExit();
                    }
                    catch { }
                }
                else
                {
                    // 若找不到 Edge / Chrome，改用預設瀏覽器開啟並顯示小視窗讓使用者結束服務
                    try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
                    MessageBox.Show(
                        "「記不註」已在瀏覽器中開啟（" + url + "）。\n\n使用完畢後請點「確定」以結束背景服務。",
                        "記不註 — 執行中",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Information
                    );
                }

                StopLocalServer();
            }
        }

        private static byte[] LoadEmbeddedHtml()
        {
            Assembly asm = Assembly.GetExecutingAssembly();
            string[] names = asm.GetManifestResourceNames();
            foreach (string name in names)
            {
                if (name.EndsWith(".html", StringComparison.OrdinalIgnoreCase))
                {
                    using (Stream s = asm.GetManifestResourceStream(name))
                    using (MemoryStream ms = new MemoryStream())
                    {
                        s.CopyTo(ms);
                        return ms.ToArray();
                    }
                }
            }
            return null;
        }

        private static int StartLocalServer()
        {
            for (int p = BasePort; p < BasePort + 10; p++)
            {
                HttpListener listener = new HttpListener();
                listener.Prefixes.Add("http://127.0.0.1:" + p + "/");
                try
                {
                    listener.Start();
                    _listener = listener;
                    Thread serverThread = new Thread(ServeLoop);
                    serverThread.IsBackground = true;
                    serverThread.Start();
                    return p;
                }
                catch
                {
                    try { listener.Close(); } catch { }
                }
            }
            return -1;
        }

        private static void ServeLoop()
        {
            while (_running && _listener != null && _listener.IsListening)
            {
                try
                {
                    HttpListenerContext ctx = _listener.GetContext();
                    ThreadPool.QueueUserWorkItem(_ => HandleRequest(ctx));
                }
                catch
                {
                    if (!_running) break;
                }
            }
        }

        private static void HandleRequest(HttpListenerContext ctx)
        {
            try
            {
                HttpListenerResponse resp = ctx.Response;
                resp.StatusCode = 200;
                resp.ContentType = "text/html; charset=utf-8";
                resp.Headers.Add("Cache-Control", "no-store");
                resp.ContentLength64 = _htmlBytes.Length;
                resp.OutputStream.Write(_htmlBytes, 0, _htmlBytes.Length);
                resp.OutputStream.Close();
            }
            catch { }
        }

        private static void StopLocalServer()
        {
            _running = false;
            try
            {
                if (_listener != null)
                {
                    _listener.Stop();
                    _listener.Close();
                }
            }
            catch { }
        }

        private static string FindChromiumBrowser()
        {
            string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);

            string[] candidates = new string[]
            {
                Path.Combine(pf86, @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(pf, @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(pf, @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(pf86, @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(localApp, @"Google\Chrome\Application\chrome.exe")
            };

            foreach (string path in candidates)
            {
                if (!string.IsNullOrEmpty(path) && File.Exists(path))
                {
                    return path;
                }
            }
            return null;
        }

        private static Process LaunchBrowserApp(string url, bool waitable)
        {
            string browserPath = FindChromiumBrowser();
            if (browserPath == null) return null;

            // 使用專屬設定檔資料夾，確保記帳紀錄、主題標籤與自訂配色永久保存且不受一般瀏覽器清理影響
            string profileDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "JiBuZhu",
                "AppProfile"
            );
            try { Directory.CreateDirectory(profileDir); } catch { }

            string args = string.Format(
                "--app=\"{0}\" --user-data-dir=\"{1}\" --window-size=1280,820 --no-first-run --no-default-browser-check --disable-features=msEdgeSidebarV2",
                url,
                profileDir
            );

            ProcessStartInfo psi = new ProcessStartInfo
            {
                FileName = browserPath,
                Arguments = args,
                UseShellExecute = false
            };

            try
            {
                return Process.Start(psi);
            }
            catch
            {
                return null;
            }
        }
    }
}

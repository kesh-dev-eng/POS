using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace ApexPosLauncher
{
    static class Program
    {
        private const string AppUrl = "http://127.0.0.1:4000";
        private const string HealthUrl = "http://127.0.0.1:4000/api/health";
        private const string DefaultRoot = @"c:\Users\kesha\OneDrive\Desktop\POS";

        private static Process _apiProcess;
        private static Process _mysqlProcess;
        private static NotifyIcon _trayIcon;
        private static int _detectedMysqlPort = 3307;

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool createdNew;
            using (var mutex = new Mutex(true, "AtlasPOS_SingleInstance_Mutex", out createdNew))
            {
                if (!createdNew)
                {
                    OpenAppWindow();
                    return;
                }

                string rootDir = ResolveRootDir();
                if (rootDir == null)
                {
                    MessageBox.Show(
                        "Could not locate ATLAS POS installation folder.\nExpected apps\\api\\dist\\server.js inside:\n" + DefaultRoot,
                        "ATLAS POS",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                    return;
                }

                if (!EnsureDatabaseRunning())
                {
                    MessageBox.Show(
                        "XAMPP MySQL (port 3306 or 3307) is not running.\nPlease install/start MySQL in XAMPP Control Panel and try again.",
                        "ATLAS POS - Database Offline",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Warning
                    );
                    return;
                }

                EnsureDatabaseExists();

                if (!IsHealthOk())
                {
                    if (!StartApiServer(rootDir))
                    {
                        MessageBox.Show(
                            "Failed to start the ATLAS POS local server. Make sure Node.js is installed.",
                            "ATLAS POS - Server Error",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Error
                        );
                        return;
                    }
                }

                SetupTrayIcon();
                OpenAppWindow();
                Application.Run();
            }
        }

        private static string ResolveRootDir()
        {
            string envDir = Environment.GetEnvironmentVariable("APEX_POS_DIR");
            if (!string.IsNullOrEmpty(envDir) && File.Exists(Path.Combine(envDir, @"apps\api\dist\server.js")))
                return envDir;

            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            if (File.Exists(Path.Combine(baseDir, @"apps\api\dist\server.js")))
                return baseDir;

            if (File.Exists(Path.Combine(DefaultRoot, @"apps\api\dist\server.js")))
                return DefaultRoot;

            return null;
        }

        private static string FindXamppDriveRoot()
        {
            foreach (var drive in new[] { @"C:\xampp", @"D:\xampp", @"E:\xampp" })
            {
                if (Directory.Exists(Path.Combine(drive, @"mysql\bin")))
                    return drive;
            }
            return null;
        }

        private static int DetectConfiguredPort(string xamppDir)
        {
            if (string.IsNullOrEmpty(xamppDir)) return 3306;
            string ini = Path.Combine(xamppDir, @"mysql\bin\my.ini");
            if (File.Exists(ini))
            {
                try
                {
                    string text = File.ReadAllText(ini);
                    var m = Regex.Match(text, @"(?m)^\s*port\s*=\s*(\d+)");
                    int port;
                    if (m.Success && int.TryParse(m.Groups[1].Value, out port))
                        return port;
                }
                catch { }
            }
            return 3306;
        }

        private static bool IsPortOpen(string host, int port)
        {
            try
            {
                using (var client = new TcpClient())
                {
                    var result = client.BeginConnect(host, port, null, null);
                    bool success = result.AsyncWaitHandle.WaitOne(TimeSpan.FromMilliseconds(400));
                    if (!success) return false;
                    client.EndConnect(result);
                    return true;
                }
            }
            catch
            {
                return false;
            }
        }

        private static bool EnsureDatabaseRunning()
        {
            string xamppDir = FindXamppDriveRoot();
            int configuredPort = DetectConfiguredPort(xamppDir);

            // Check configured port, 3307, and 3306
            foreach (var p in new[] { configuredPort, 3307, 3306 })
            {
                if (IsPortOpen("127.0.0.1", p))
                {
                    _detectedMysqlPort = p;
                    return true;
                }
            }

            if (!string.IsNullOrEmpty(xamppDir))
            {
                string mysqld = Path.Combine(xamppDir, @"mysql\bin\mysqld.exe");
                string myIni = Path.Combine(xamppDir, @"mysql\bin\my.ini");
                if (File.Exists(mysqld))
                {
                    try
                    {
                        string args = File.Exists(myIni)
                            ? string.Format("--defaults-file=\"{0}\" --standalone", myIni)
                            : "--standalone";

                        _mysqlProcess = Process.Start(new ProcessStartInfo
                        {
                            FileName = mysqld,
                            Arguments = args,
                            CreateNoWindow = true,
                            UseShellExecute = false,
                            WindowStyle = ProcessWindowStyle.Hidden
                        });

                        for (int i = 0; i < 24; i++)
                        {
                            Thread.Sleep(500);
                            foreach (var p in new[] { configuredPort, 3307, 3306 })
                            {
                                if (IsPortOpen("127.0.0.1", p))
                                {
                                    _detectedMysqlPort = p;
                                    return true;
                                }
                            }
                        }
                    }
                    catch
                    {
                        return false;
                    }
                }
            }

            return false;
        }

        private static void EnsureDatabaseExists()
        {
            string xamppDir = FindXamppDriveRoot();
            if (string.IsNullOrEmpty(xamppDir)) return;

            string mysqlExe = Path.Combine(xamppDir, @"mysql\bin\mysql.exe");
            if (!File.Exists(mysqlExe)) return;

            try
            {
                var p = Process.Start(new ProcessStartInfo
                {
                    FileName = mysqlExe,
                    Arguments = string.Format(
                        "-h 127.0.0.1 -P {0} -u root -e \"CREATE DATABASE IF NOT EXISTS hardware_pos CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;\"",
                        _detectedMysqlPort
                    ),
                    CreateNoWindow = true,
                    UseShellExecute = false,
                    WindowStyle = ProcessWindowStyle.Hidden
                });
                if (p != null) p.WaitForExit(5000);
            }
            catch { }
        }

        private static bool IsHealthOk()
        {
            try
            {
                var req = (HttpWebRequest)WebRequest.Create(HealthUrl);
                req.Timeout = 1000;
                using (var resp = (HttpWebResponse)req.GetResponse())
                {
                    return resp.StatusCode == HttpStatusCode.OK;
                }
            }
            catch
            {
                return false;
            }
        }

        private static bool StartApiServer(string rootDir)
        {
            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = "node",
                    Arguments = @"apps\api\dist\server.js",
                    WorkingDirectory = rootDir,
                    CreateNoWindow = true,
                    UseShellExecute = false,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                psi.EnvironmentVariables["NODE_ENV"] = "production";
                psi.EnvironmentVariables["DATABASE_URL"] = string.Format(
                    "mysql://root@127.0.0.1:{0}/hardware_pos",
                    _detectedMysqlPort
                );
                if (string.IsNullOrEmpty(psi.EnvironmentVariables["JWT_ACCESS_SECRET"]))
                    psi.EnvironmentVariables["JWT_ACCESS_SECRET"] = "atlas-pos-local-access-secret-key-min-32-chars";
                if (string.IsNullOrEmpty(psi.EnvironmentVariables["JWT_REFRESH_SECRET"]))
                    psi.EnvironmentVariables["JWT_REFRESH_SECRET"] = "atlas-pos-local-refresh-secret-key-min-32-chars";

                _apiProcess = Process.Start(psi);

                // Allow up to 30 seconds on first launch if prisma db push is creating tables
                for (int i = 0; i < 60; i++)
                {
                    Thread.Sleep(500);
                    if (IsHealthOk())
                        return true;
                }
                return false;
            }
            catch
            {
                return false;
            }
        }

        private static void OpenAppWindow()
        {
            string[] candidates =
            {
                @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Google\Chrome\Application\chrome.exe",
                @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
            };

            foreach (var exe in candidates)
            {
                if (File.Exists(exe))
                {
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = exe,
                        Arguments = "--app=" + AppUrl + " --window-size=1366,850",
                        UseShellExecute = true
                    });
                    return;
                }
            }

            Process.Start(new ProcessStartInfo { FileName = AppUrl, UseShellExecute = true });
        }

        private static void SetupTrayIcon()
        {
            var menu = new ContextMenuStrip();
            menu.Items.Add("Open ATLAS POS", null, (s, e) => OpenAppWindow());
            menu.Items.Add("Exit (Stop Server)", null, (s, e) => Shutdown());

            _trayIcon = new NotifyIcon
            {
                Icon = SystemIcons.Application,
                Text = "ATLAS POS - Running",
                Visible = true,
                ContextMenuStrip = menu
            };
            _trayIcon.DoubleClick += (s, e) => OpenAppWindow();
        }

        private static void Shutdown()
        {
            if (_trayIcon != null)
            {
                _trayIcon.Visible = false;
                _trayIcon.Dispose();
            }

            try
            {
                if (_apiProcess != null && !_apiProcess.HasExited)
                    _apiProcess.Kill();
            }
            catch { }

            Application.Exit();
        }
    }
}

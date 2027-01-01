// The Windows launcher: starts the journal server hidden, opens the journal in its own window, and waits by the clock.
// Built by scripts/build-exe.mjs with the C# 5 compiler that comes with Windows, so newer syntax will not compile.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Reminis")]
[assembly: AssemblyProduct("Reminis")]
[assembly: AssemblyDescription("Reminis: your digital companion")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Launcher
{
    static readonly string Home = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Port = Environment.GetEnvironmentVariable("PORT") ?? "3001";
    // The same address as `npm start`, because the browser keeps themes for each address.
    static readonly string Address = "http://localhost:" + Port;
    static readonly Queue<string> Said = new Queue<string>();

    [STAThread]
    static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        bool quiet = Array.IndexOf(args, "--no-window") >= 0;
        bool first;
        using (new Mutex(true, "Reminis-" + Port, out first))
        {
            Process server = null;
            try
            {
                // Something else may be running the journal already, such as `npm start`. Then this only opens it.
                if (!Answers())
                {
                    if (first) server = Start();
                    WaitFor(server);
                }
            }
            catch (Exception error)
            {
                Stop(server);
                if (quiet) Environment.Exit(1);
                MessageBox.Show(error.Message, "Reminis could not start", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }
            if (!quiet) Open();
            if (server != null) StayByTheClock(server);
        }
    }

    static string DataFolder()
    {
        string chosen = Environment.GetEnvironmentVariable("JOURNAL_DATA_DIR");
        if (!string.IsNullOrEmpty(chosen)) return Path.GetFullPath(chosen);
        string note = Path.Combine(Home, "data-folder.txt");
        if (File.Exists(note))
        {
            string folder = File.ReadAllText(note).Trim();
            if (Directory.Exists(folder)) return folder;
            // Starting an empty journal here instead would look as if every page had been lost.
            if (folder != "") throw new Exception("Your journal folder was not found:\n" + folder + "\n\nCorrect the path in data-folder.txt, or delete that file to start a new journal next to Reminis.exe.");
        }
        return Path.Combine(Home, "data");
    }

    static Process Start()
    {
        string app = Path.Combine(Home, "app");
        string node = Path.Combine(app, "node.exe");
        if (!File.Exists(node)) throw new Exception("The \"app\" folder is missing. Keep it next to Reminis.exe.");
        var info = new ProcessStartInfo(node, "--disable-warning=ExperimentalWarning server.mjs");
        info.WorkingDirectory = app;
        info.UseShellExecute = false;
        info.CreateNoWindow = true;
        info.RedirectStandardInput = true;
        info.RedirectStandardOutput = true;
        info.RedirectStandardError = true;
        info.EnvironmentVariables["JOURNAL_DATA_DIR"] = DataFolder();
        info.EnvironmentVariables["PORT"] = Port;
        info.EnvironmentVariables.Remove("NODE_OPTIONS");
        var server = new Process();
        server.StartInfo = info;
        DataReceivedEventHandler keep = delegate(object sender, DataReceivedEventArgs e)
        {
            if (e.Data == null) return;
            lock (Said) { Said.Enqueue(e.Data); if (Said.Count > 12) Said.Dequeue(); }
        };
        server.OutputDataReceived += keep;
        server.ErrorDataReceived += keep;
        server.Start();
        server.BeginOutputReadLine();
        server.BeginErrorReadLine();
        return server;
    }

    static bool Answers()
    {
        try
        {
            var request = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + Port + "/api/journals");
            request.Proxy = null;
            request.Timeout = 1500;
            using (var response = request.GetResponse())
            using (var reader = new StreamReader(response.GetResponseStream()))
                return reader.ReadToEnd().Contains("\"main\"");
        }
        catch (WebException) { return false; }
    }

    static void WaitFor(Process server)
    {
        var clock = Stopwatch.StartNew();
        while (!Answers())
        {
            if (server != null && server.HasExited)
            {
                server.WaitForExit();
                string said;
                lock (Said) said = string.Join("\n", Said.ToArray());
                if (said.Contains("EADDRINUSE")) said = "Another program is using port " + Port + ". Close it and try again.";
                throw new Exception(said);
            }
            if (clock.Elapsed.TotalSeconds > 30) throw new Exception("The journal did not answer. Try again.");
            Thread.Sleep(150);
        }
    }

    static string Installed(string browser)
    {
        foreach (var root in new[] { Registry.CurrentUser, Registry.LocalMachine })
            using (var key = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + browser))
            {
                string path = key == null ? null : key.GetValue(null) as string;
                if (path != null && File.Exists(path.Trim('"'))) return path.Trim('"');
            }
        return null;
    }

    static void Open()
    {
        // Chrome first, because translating voice notes needs it.
        string browser = Installed("chrome.exe") ?? Installed("msedge.exe");
        if (browser != null) Process.Start(browser, "--app=" + Address);
        else Process.Start(Address);
    }

    static void StayByTheClock(Process server)
    {
        var menu = new ContextMenuStrip();
        menu.Items.Add("Open Reminis", null, delegate { Open(); });
        menu.Items.Add("Quit", null, delegate { Application.Exit(); });
        using (var icon = new NotifyIcon())
        {
            icon.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            icon.Text = "Reminis";
            icon.ContextMenuStrip = menu;
            icon.DoubleClick += delegate { Open(); };
            icon.Visible = true;
            var watch = new System.Windows.Forms.Timer();
            watch.Interval = 2000;
            watch.Tick += delegate { if (server.HasExited) Application.Exit(); };
            watch.Start();
            Application.Run();
            icon.Visible = false;
        }
        Stop(server);
    }

    // The server closes the journal by itself when its input ends, which also happens if this program is killed.
    static void Stop(Process server)
    {
        if (server == null || server.HasExited) return;
        server.StandardInput.Close();
        if (!server.WaitForExit(5000)) server.Kill();
    }
}

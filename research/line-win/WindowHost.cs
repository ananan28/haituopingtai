using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Drawing;

static class WindowHost {
    const string User = "user32.dll";
    [DllImport(User)] static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport(User)] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport(User)] static extern IntPtr GetWindowDpiAwarenessContext(IntPtr hwnd);
    [DllImport(User)] static extern bool AreDpiAwarenessContextsEqual(IntPtr a, IntPtr b);
    [DllImport(User)] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out int pid);
    [DllImport(User)] static extern IntPtr GetParent(IntPtr hwnd);
    [DllImport(User)] static extern IntPtr SetParent(IntPtr hwnd, IntPtr parent);
    [DllImport(User)] static extern int GetWindowLong(IntPtr hwnd, int index);
    [DllImport(User)] static extern int SetWindowLong(IntPtr hwnd, int index, int value);
    [DllImport(User)] static extern bool GetWindowRect(IntPtr hwnd, out Rect r);
    [DllImport(User)] static extern bool GetClientRect(IntPtr hwnd, out Rect r);
    [DllImport(User)] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport(User)] static extern bool IsIconic(IntPtr hwnd);
    [DllImport(User)] static extern bool IsZoomed(IntPtr hwnd);
    [DllImport(User)] static extern bool ShowWindowAsync(IntPtr hwnd, int command);
    [DllImport(User)] static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x,int y,int width,int height,uint flags);
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int left,top,right,bottom; }
    static IntPtr host, guest;
    static int guestPid, hostPid, style;
    static Rect original;
    static bool changed;
    static bool Owns(IntPtr hwnd, int expected) {
        int pid;
        return GetWindowThreadProcessId(hwnd, out pid) != 0 && pid == expected;
    }
    static void Check(bool condition, string code) {
        if (!condition) throw new InvalidOperationException(code);
    }
    static void Bind() {
        Check(Owns(host, hostPid) && Owns(guest, guestPid) && hostPid != guestPid, "invalid-owner");
        Check(GetParent(guest)==IntPtr.Zero && !IsIconic(guest) && !IsZoomed(guest), "restore-normal-size");
        Check(AreDpiAwarenessContextsEqual(GetWindowDpiAwarenessContext(host),GetWindowDpiAwarenessContext(guest)), "dpi-mismatch");
        Check(GetWindowRect(guest,out original), "bad-rect");
        style = GetWindowLong(guest,-16);
        Check((style & 0x40000000)==0, "not-top-level");
        changed = true;
        // WS_CHILD, without WS_POPUP, caption, sizing frame or system menu.
        SetWindowLong(guest,-16,(style & ~unchecked((int)0x80cf0000)) | 0x40000000);
        SetParent(guest,host);
        Check(GetParent(guest)==host, "attach-failed");
    }
    static void Restore() {
        if (!changed || !Owns(guest,guestPid)) return;
        SetParent(guest,IntPtr.Zero);
        SetWindowLong(guest,-16,style);
        Check(SetWindowPos(guest,IntPtr.Zero,original.left,original.top,original.right-original.left,
            original.bottom-original.top,0x0034), "restore-rect");
        if ((style & 0x10000000)!=0) ShowWindowAsync(guest,4);
        Check(GetParent(guest)==IntPtr.Zero && GetWindowLong(guest,-16)==style,"restore-style");
        changed=false;
    }
    static void Position(string[] a) {
        Rect client;
        Check(GetClientRect(host,out client),"host-closed");
        int x=int.Parse(a[0]), y=int.Parse(a[1]), w=int.Parse(a[2]), h=int.Parse(a[3]);
        int vw=int.Parse(a[4]), vh=int.Parse(a[5]);
        Check(vw>0 && vh>0 && x>=0 && y>=0 && w>0 && h>0 && w<=vw-x && h<=vh-y,"outside-viewport");
        // Map CSS edges to native client pixels, including fractional scaling.
        int right=(int)((long)(x+w)*client.right/vw), bottom=(int)((long)(y+h)*client.bottom/vh);
        x=(int)((long)x*client.right/vw); y=(int)((long)y*client.bottom/vh);
        w=right-x; h=bottom-y;
        Check(x>=0 && y>=0 && w>0 && h>0 && w<=client.right-x && h<=client.bottom-y,"outside-host");
        Check(SetWindowPos(guest,IntPtr.Zero,x,y,w,h,0x70),"resize-failed");
        Rect actual;
        Check(GetWindowRect(guest,out actual) && actual.right-actual.left==w && actual.bottom-actual.top==h,"size-mismatch");
    }
    [STAThread] static int Main(string[] args) {
        SetProcessDpiAwarenessContext(new IntPtr(-4));
        if (args[0]=="fixture") {
            // Only configure our own disposable test window; never change LINE DPI.
            SetThreadDpiAwarenessContext(new IntPtr(-4));
            using (var form=new Form { Text="Haituo test fixture", Size=new Size(420,320) }) {
                form.Controls.Add(new TextBox { Text="Offline fixture", Dock=DockStyle.Top });
                Console.WriteLine(form.Handle.ToInt64());
                Application.Run();
            }
            return 0;
        }
        try {
            host=new IntPtr(long.Parse(args[0])); hostPid=int.Parse(args[1]);
            guest=new IntPtr(long.Parse(args[2])); guestPid=int.Parse(args[3]);
            if (args.Length==5 && args[4]=="probe") {
                Check(Owns(host,hostPid) && Owns(guest,guestPid),"invalid-owner");
                for(int n=-1;n>=-5;n--) {
                    if(AreDpiAwarenessContextsEqual(GetWindowDpiAwarenessContext(host),new IntPtr(n))) Console.WriteLine("Host "+n);
                    if(AreDpiAwarenessContextsEqual(GetWindowDpiAwarenessContext(guest),new IntPtr(n))) Console.WriteLine("Guest "+n);
                }
                Console.WriteLine("Matching DPI contexts: " + AreDpiAwarenessContextsEqual(
                    GetWindowDpiAwarenessContext(host),GetWindowDpiAwarenessContext(guest)));
                return 0;
            }
            try {
                Bind();
                Console.WriteLine("attached");
                string line;
                while ((line=Console.ReadLine())!=null && line!="detach") {
                    Check(Owns(host,hostPid) && Owns(guest,guestPid) && GetParent(guest)==host,"window-changed");
                    if (line=="hide") {
                        Check(SetWindowPos(guest,IntPtr.Zero,0,0,0,0,0x97),"hide-failed");
                        Check((GetWindowLong(guest,-16)&0x10000000)==0,"still-visible");
                    } else if (line!="check") Position(line.Split(' '));
                    Console.WriteLine("ok");
                }
            } finally { Restore(); }
            Console.WriteLine("detached");
            return 0;
        } catch (Exception e) { Console.Error.WriteLine(e.Message); return 1; }
    }
}

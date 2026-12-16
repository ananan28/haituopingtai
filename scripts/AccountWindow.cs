using System;
using System.Runtime.InteropServices;

// Attach only the two windows supplied by our broker, verifying ownership.
internal static class AccountWindow {
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern IntPtr SetParent(IntPtr child,IntPtr parent);
    [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr child);
    [DllImport("user32.dll",EntryPoint="GetWindowLongW")] static extern int GetStyle(IntPtr h,int index);
    [DllImport("user32.dll",EntryPoint="SetWindowLongW")] static extern int SetStyle(IntPtr h,int index,int value);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h,int how);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr ctx);

    static bool Owned(IntPtr handle,uint expected) {
        uint pid;
        return GetWindowThreadProcessId(handle,out pid)!=0 && pid==expected;
    }
    static bool ProcessLine(IntPtr host,uint owner,uint worker,string[] parts) {
        IntPtr child=new IntPtr(long.Parse(parts[1]));
        if(!Owned(host,owner)||!Owned(child,worker)||owner==worker)return false;
        if(parts.Length==2){
            int style=GetStyle(child,-16);
            SetStyle(child,-16,(style & ~unchecked((int)0x80CF0000))|0x40000000);
            SetParent(child,host);
            return GetParent(child)==host;
        }
        if(parts.Length!=7||GetParent(child)!=host)return false;
        double scale=GetDpiForWindow(host)/96.0;
        int[] p=new int[4];
        for(int i=0;i<4;i++)p[i]=(int)Math.Round(int.Parse(parts[i+2])*scale);
        // Position asynchronously so a busy renderer cannot stall other accounts.
        uint visibility=parts[6]=="1"?0x0040u:0x0080u;
        return SetWindowPos(child,IntPtr.Zero,p[0],p[1],p[2],p[3],0x4030u|visibility);
    }
    static int Main(string[] args) {
        if(args.Length!=2)return 1;
        SetProcessDpiAwarenessContext(new IntPtr(-4));
        IntPtr host=new IntPtr(long.Parse(args[0]));
        uint owner=uint.Parse(args[1]);
        string line;
        while((line=Console.ReadLine())!=null){
            string[] parts=line.Split(' ');
            uint worker=uint.Parse(parts[0]);
            if(!ProcessLine(host,owner,worker,parts))Console.WriteLine(worker+" failed");
            else if(parts.Length==2)Console.WriteLine(worker+" attached");
        }
        return 0;
    }
}

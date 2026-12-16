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
    static int Main(string[] args) {
        if(args.Length!=4)return 1;
        SetProcessDpiAwarenessContext(new IntPtr(-4));
        IntPtr host=new IntPtr(long.Parse(args[0])),child=new IntPtr(long.Parse(args[2]));
        uint owner=uint.Parse(args[1]),worker=uint.Parse(args[3]);
        if(!Owned(host,owner)||!Owned(child,worker)||owner==worker)return 2;
        int style=GetStyle(child,-16);
        SetStyle(child,-16,(style & ~unchecked((int)0x80CF0000))|0x40000000);
        SetParent(child,host);
        if(GetParent(child)!=host)return 3;
        Console.WriteLine("attached");
        string line;
        while((line=Console.ReadLine())!=null){
            if(!Owned(host,owner)||!Owned(child,worker)||GetParent(child)!=host)return 4;
            string[] parts=line.Split(' ');
            if(parts.Length!=5)return 5;
            double scale=GetDpiForWindow(host)/96.0;
            int[] p=new int[4];
            for(int i=0;i<4;i++)p[i]=(int)Math.Round(int.Parse(parts[i])*scale);
            if(!SetWindowPos(child,IntPtr.Zero,p[0],p[1],p[2],p[3],0x0030))return 6;
            ShowWindow(child,parts[4]=="1"?4:0);
        }
        return 0;
    }
}

using System;
using System.Runtime.InteropServices;
using System.IO;
using System.Threading;

public static class LineWindow {
    [StructLayout(LayoutKind.Sequential)] struct Rect {public int x,y,right,bottom;}
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
    [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr SetParent(IntPtr h,IntPtr parent);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Rect r);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern int GetWindowLongW(IntPtr h,int index);
    [DllImport("user32.dll")] static extern int SetWindowLongW(IntPtr h,int index,int value);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
    static bool Owned(IntPtr h,uint pid){
        uint actual;
        return GetWindowThreadProcessId(h,out actual)!=0 && actual==pid;
    }
    public static void Run(long hostHandle,uint owner,long handle,uint worker){
        // The user may have switched accounts during signature verification.
        Console.WriteLine("ready");
        Console.Out.Flush();
        if(Console.ReadLine()!="attach")return;
        IntPtr host=new IntPtr(hostHandle),child=new IntPtr(handle);
        if(owner==worker||!Owned(host,owner)||!Owned(child,worker)||GetParent(child)!=IntPtr.Zero||
           !IsWindowVisible(child)||IsIconic(child)||IsZoomed(child))throw new InvalidOperationException();
        IntPtr old=SetThreadDpiAwarenessContext(new IntPtr(-4));
        int style=GetWindowLongW(child,-16);
        Rect r;
        if(!GetWindowRect(child,out r))throw new InvalidOperationException();
        try{
            SetWindowPos(child,IntPtr.Zero,0,0,0,0,0x97);
            SetWindowLongW(child,-16,(style & ~unchecked((int)0x90CF0000))|0x40000000);
            SetParent(child,host);
            if(GetParent(child)!=host)throw new InvalidOperationException();
            Console.WriteLine("attached");
            Console.Out.Flush();
            string line;
            while((line=Console.ReadLine())!=null && line!="close"){
                if(!Owned(host,owner)||!Owned(child,worker)||GetParent(child)!=host)break;
                if(line=="ping")continue;
                string[] parts=line.Split(' ');
                if(parts.Length!=5)break;
                double scale=GetDpiForWindow(host)/96.0;
                int[] p=new int[4];
                for(int i=0;i<4;i++)p[i]=(int)Math.Round(int.Parse(parts[i])*scale);
                if(!SetWindowPos(child,IntPtr.Zero,p[0],p[1],p[2],p[3],0x30u|(parts[4]=="1"?0x40u:0x80u)))break;
            }
        }finally{
            if(Owned(child,worker)){
                SetParent(child,IntPtr.Zero);
                SetWindowLongW(child,-16,style);
                SetWindowPos(child,IntPtr.Zero,r.x,r.y,r.right-r.x,r.bottom-r.y,0x74);
            }
            SetThreadDpiAwarenessContext(old);
        }
    }
}

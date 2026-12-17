using System;
using System.Runtime.InteropServices;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Automation;
using System.Text;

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
    public static bool Incoming(System.Windows.Rect r,System.Windows.Rect w){
        double x=(r.Left-w.Left)/w.Width;
        return w.Contains(r)&&r.Width>4&&r.Height>4&&x>0.26&&x<0.62&&
            r.Right<w.Right-w.Width*0.08&&r.Top>w.Top+w.Height*0.14&&r.Bottom<w.Bottom-w.Height*0.18;
    }
    static string Latest(IntPtr child,uint worker){
        if(!Owned(child,worker)||!IsWindowVisible(child))return "";
        var root=AutomationElement.FromHandle(child);
        var bounds=root.Current.BoundingRectangle;
        var walker=TreeWalker.ControlViewWalker;
        var pending=new System.Collections.Generic.Stack<Tuple<AutomationElement,bool>>();
        pending.Push(Tuple.Create(root,false));
        string answer="";
        double best=double.MinValue;
        var clock=System.Diagnostics.Stopwatch.StartNew();
        for(int n=0;n<450&&pending.Count>0&&clock.ElapsedMilliseconds<550;n++){
            var next=pending.Pop();
            var element=next.Item1;
            var info=element.Current;
            if(info.ProcessId!=worker||info.IsPassword||info.IsOffscreen)continue;
            var kind=info.ControlType;
            if(kind==ControlType.Text){
                var r=info.BoundingRectangle;
                if(next.Item2&&r.Bottom>best&&Incoming(r,bounds)){
                    string text=info.Name;
                    if(!string.IsNullOrWhiteSpace(text)&&text.Length<=2000){best=r.Bottom;answer=text;}
                }
                continue;
            }
            if(kind==ControlType.Edit||kind==ControlType.Button||kind==ControlType.Menu||
               kind==ControlType.ToolBar||kind==ControlType.ComboBox||kind==ControlType.Hyperlink)continue;
            bool inside=next.Item2||kind==ControlType.List||kind==ControlType.DataGrid||kind==ControlType.ListItem;
            var item=walker.GetFirstChild(element);
            for(int i=0;i<100&&item!=null&&clock.ElapsedMilliseconds<550;i++){
                pending.Push(Tuple.Create(item,inside));item=walker.GetNextSibling(item);
            }
        }
        return answer;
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
            Task<string> reading=null;
            string line;
            while((line=Console.ReadLine())!=null && line!="close"){
                if(!Owned(host,owner)||!Owned(child,worker)||GetParent(child)!=host)break;
                if(line=="ping")continue;
                if(line.StartsWith("read ")){
                    string answer="";
                    if(reading==null||reading.IsCompleted){
                        reading=Task.Run(()=>{try{return Latest(child,worker);}catch{return "";}});
                        if(reading.Wait(850))answer=reading.Result;
                    }
                    Console.WriteLine("text "+line.Substring(5)+" "+Convert.ToBase64String(Encoding.UTF8.GetBytes(answer)));
                    Console.Out.Flush();
                    continue;
                }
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

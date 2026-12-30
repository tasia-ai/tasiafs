// Build from the project root after running desktop/bundle.py.
#define UNICODE
#define _UNICODE
#include <windows.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <stdio.h>
#include <stdint.h>
__asm__(".section .rdata,\"dr\"\n.globl html_start\nhtml_start:\n.incbin \"TasiaFS-1.0.html\"\n.globl html_end\nhtml_end:\n");
extern const unsigned char html_start[], html_end[];

static int fail(void){
    MessageBoxW(NULL,L"Could not open the offline app. Use the portable HTML version.",L"TasiaFS",MB_OK|MB_ICONERROR);
    return 1;
}
int WINAPI WinMain(HINSTANCE instance,HINSTANCE previous,LPSTR command,int show){
    WCHAR dir[MAX_PATH],path[MAX_PATH],edge[MAX_PATH],url[2048],arg[2100];
    if(FAILED(SHGetFolderPathW(NULL,CSIDL_LOCAL_APPDATA,NULL,0,dir)) ||
       !PathAppendW(dir,L"TasiaFS"))return fail();
    if(!CreateDirectoryW(dir,NULL)&&GetLastError()!=ERROR_ALREADY_EXISTS)return fail();
    if((GetFileAttributesW(dir)&FILE_ATTRIBUTE_REPARSE_POINT)!=0)return fail();
    if(!PathCombineW(path,dir,L"TasiaFS-1.0.html"))return fail();
    WCHAR temp[MAX_PATH];
    if(!GetTempFileNameW(dir,L"tfs",0,temp))return fail();
    HANDLE f=CreateFileW(temp,GENERIC_WRITE,0,NULL,TRUNCATE_EXISTING,FILE_ATTRIBUTE_NORMAL,NULL);
    if(f==INVALID_HANDLE_VALUE){DeleteFileW(temp);return fail();}
    DWORD count=0,n=(DWORD)((uintptr_t)html_end-(uintptr_t)html_start);
    BOOL ok=WriteFile(f,html_start,n,&count,NULL);
    CloseHandle(f);
    if(!ok||count!=n||!MoveFileExW(temp,path,MOVEFILE_REPLACE_EXISTING|MOVEFILE_WRITE_THROUGH)){
        DeleteFileW(temp);return fail();
    }
    DWORD size=2048;
    if(SUCCEEDED(UrlCreateFromPathW(path,url,&size,0))){
        swprintf(arg,2100,L"--app=\"%ls\"",url);
        int roots[]={CSIDL_PROGRAM_FILESX86,CSIDL_PROGRAM_FILES};
        for(int i=0;i<2;i++){
            if(SUCCEEDED(SHGetFolderPathW(NULL,roots[i],NULL,0,edge))&&
               PathAppendW(edge,L"Microsoft\\Edge\\Application\\msedge.exe")&&
               PathFileExistsW(edge)&&(INT_PTR)ShellExecuteW(NULL,L"open",edge,arg,NULL,SW_SHOWNORMAL)>32)return 0;
        }
    }
    return (INT_PTR)ShellExecuteW(NULL,L"open",path,NULL,NULL,SW_SHOWNORMAL)>32?0:fail();
}

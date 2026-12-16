Unicode true
RequestExecutionLevel user
SetCompressor zlib
Name "鸭鸭小镇全镇互动版 0.5.1"
OutFile "鸭鸭小镇-0.5.1-全镇互动版-安装程序.exe"
InstallDir "$LOCALAPPDATA\Programs\DuckTownJourney051"
Icon "town\electron-shell\resources\icon.ico"
UninstallIcon "town\electron-shell\resources\icon.ico"
VIProductVersion "0.5.1.0"
VIAddVersionKey "ProductName" "鸭鸭小镇全镇互动版"
VIAddVersionKey "ProductVersion" "0.5.1"
VIAddVersionKey "FileVersion" "0.5.1"
VIAddVersionKey "FileDescription" "鸭鸭小镇 0.5.1 用户安装程序"
VIAddVersionKey "LegalCopyright" "Duck Town"
!define LINK "鸭鸭小镇全镇互动版 0.5.1.lnk"
!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\DuckTownJourney051"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
LoadLanguageFile "${NSISDIR}\Contrib\Language files\SimpChinese.nlf"

Section "DuckTown"
  SetShellVarContext current
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\DuckTownJourney051"
  IfFileExists "$INSTDIR\*.*" occupied
  IfFileExists "$DESKTOP\${LINK}" occupied
  IfFileExists "$SMPROGRAMS\${LINK}" occupied
  ReadRegStr $0 HKCU "${REGKEY}" "UninstallString"
  StrCmp $0 "" begin occupied
  occupied:
  MessageBox MB_OK "此版本的安装目录或快捷方式已存在，请从桌面打开游戏。" /SD IDOK
  SetErrorLevel 10
  Quit
  begin:
  SetOverwrite off
  ClearErrors
  SetOutPath "$INSTDIR"
  File /r "DuckTown-0.5.1\*"
  File /oname=DuckTown.ico "town\electron-shell\resources\icon.ico"
  IfErrors failed
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\${LINK}" "$INSTDIR\DuckTown.exe" "" "$INSTDIR\DuckTown.ico"
  CreateShortCut "$SMPROGRAMS\${LINK}" "$INSTDIR\DuckTown.exe" "" "$INSTDIR\DuckTown.ico"
  IfErrors failed
  WriteRegStr HKCU "${REGKEY}" "DisplayName" "鸭鸭小镇全镇互动版 0.5.1"
  WriteRegStr HKCU "${REGKEY}" "DisplayVersion" "0.5.1"
  WriteRegStr HKCU "${REGKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${REGKEY}" "DisplayIcon" "$INSTDIR\DuckTown.ico"
  WriteRegStr HKCU "${REGKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${REGKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${REGKEY}" "NoRepair" 1
  IfErrors failed
  SetErrorLevel 0
  Goto done
  failed:
  SetErrorLevel 11
  Abort
  done:
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  StrCmp $INSTDIR "$LOCALAPPDATA\Programs\DuckTownJourney051" +2
  Abort
  ClearErrors
  Delete "$INSTDIR\DuckTown.exe"
  IfErrors 0 +2
  Abort "请先退出鸭鸭小镇。"
  Delete "$INSTDIR\chrome_100_percent.pak"
  Delete "$INSTDIR\chrome_200_percent.pak"
  Delete "$INSTDIR\d3dcompiler_47.dll"
  Delete "$INSTDIR\ffmpeg.dll"
  Delete "$INSTDIR\icudtl.dat"
  Delete "$INSTDIR\libEGL.dll"
  Delete "$INSTDIR\libGLESv2.dll"
  Delete "$INSTDIR\LICENSE.electron.txt"
  Delete "$INSTDIR\LICENSES.chromium.html"
  Delete "$INSTDIR\resources.pak"
  Delete "$INSTDIR\snapshot_blob.bin"
  Delete "$INSTDIR\v8_context_snapshot.bin"
  Delete "$INSTDIR\vk_swiftshader.dll"
  Delete "$INSTDIR\vk_swiftshader_icd.json"
  Delete "$INSTDIR\vulkan-1.dll"
  Delete "$INSTDIR\游玩说明.txt"
  Delete "$INSTDIR\locales\af.pak"
  Delete "$INSTDIR\locales\am.pak"
  Delete "$INSTDIR\locales\ar.pak"
  Delete "$INSTDIR\locales\bg.pak"
  Delete "$INSTDIR\locales\bn.pak"
  Delete "$INSTDIR\locales\ca.pak"
  Delete "$INSTDIR\locales\cs.pak"
  Delete "$INSTDIR\locales\da.pak"
  Delete "$INSTDIR\locales\de.pak"
  Delete "$INSTDIR\locales\el.pak"
  Delete "$INSTDIR\locales\en-GB.pak"
  Delete "$INSTDIR\locales\en-US.pak"
  Delete "$INSTDIR\locales\es-419.pak"
  Delete "$INSTDIR\locales\es.pak"
  Delete "$INSTDIR\locales\et.pak"
  Delete "$INSTDIR\locales\fa.pak"
  Delete "$INSTDIR\locales\fi.pak"
  Delete "$INSTDIR\locales\fil.pak"
  Delete "$INSTDIR\locales\fr.pak"
  Delete "$INSTDIR\locales\gu.pak"
  Delete "$INSTDIR\locales\he.pak"
  Delete "$INSTDIR\locales\hi.pak"
  Delete "$INSTDIR\locales\hr.pak"
  Delete "$INSTDIR\locales\hu.pak"
  Delete "$INSTDIR\locales\id.pak"
  Delete "$INSTDIR\locales\it.pak"
  Delete "$INSTDIR\locales\ja.pak"
  Delete "$INSTDIR\locales\kn.pak"
  Delete "$INSTDIR\locales\ko.pak"
  Delete "$INSTDIR\locales\lt.pak"
  Delete "$INSTDIR\locales\lv.pak"
  Delete "$INSTDIR\locales\ml.pak"
  Delete "$INSTDIR\locales\mr.pak"
  Delete "$INSTDIR\locales\ms.pak"
  Delete "$INSTDIR\locales\nb.pak"
  Delete "$INSTDIR\locales\nl.pak"
  Delete "$INSTDIR\locales\pl.pak"
  Delete "$INSTDIR\locales\pt-BR.pak"
  Delete "$INSTDIR\locales\pt-PT.pak"
  Delete "$INSTDIR\locales\ro.pak"
  Delete "$INSTDIR\locales\ru.pak"
  Delete "$INSTDIR\locales\sk.pak"
  Delete "$INSTDIR\locales\sl.pak"
  Delete "$INSTDIR\locales\sr.pak"
  Delete "$INSTDIR\locales\sv.pak"
  Delete "$INSTDIR\locales\sw.pak"
  Delete "$INSTDIR\locales\ta.pak"
  Delete "$INSTDIR\locales\te.pak"
  Delete "$INSTDIR\locales\th.pak"
  Delete "$INSTDIR\locales\tr.pak"
  Delete "$INSTDIR\locales\uk.pak"
  Delete "$INSTDIR\locales\ur.pak"
  Delete "$INSTDIR\locales\vi.pak"
  Delete "$INSTDIR\locales\zh-CN.pak"
  Delete "$INSTDIR\locales\zh-TW.pak"
  Delete "$INSTDIR\resources\app.asar"
  Delete "$INSTDIR\resources\elevate.exe"
  Delete "$DESKTOP\${LINK}"
  Delete "$SMPROGRAMS\${LINK}"
  DeleteRegKey HKCU "${REGKEY}"
  Delete "$INSTDIR\DuckTown.ico"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR\locales"
  RMDir "$INSTDIR\resources"
  RMDir "$INSTDIR"
SectionEnd

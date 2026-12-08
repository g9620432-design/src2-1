; Установщик HSR Chest Overlay (NSIS 3, Unicode). Автор программы: z1kzak
Unicode true
ManifestDPIAware true
SetCompressor /SOLID lzma

!ifndef APPVER
  !define APPVER "3.0.0"
!endif
!ifndef SRC
  !define SRC "C:\Users\oleg\.zcode\workspace\draft-3d55a6d5-cde8-4526-b2c9-ab0f5d2e71aa\dist\HSR Chest Overlay-win32-x64"
!endif
!ifndef OUTDIR
  !define OUTDIR "C:\Users\oleg\.zcode\workspace\draft-3d55a6d5-cde8-4526-b2c9-ab0f5d2e71aa\dist"
!endif
!define APPNAME "HSR Chest Overlay"
!define AUTHOR "z1kzak"
!define EXE "HSR Chest Overlay.exe"
!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\HSRChestOverlay"
!define APPKEY "Software\HSRChestOverlay"

!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "Sections.nsh"

Name "${APPNAME} ${APPVER}"
Caption "Установка ${APPNAME} ${APPVER}"
UninstallCaption "Удаление ${APPNAME}"
OutFile "${OUTDIR}/HSR-Chest-Overlay-Setup-${APPVER}.exe"
InstallDir "$LOCALAPPDATA\Programs\${APPNAME}"
InstallDirRegKey HKCU "${APPKEY}" "InstallDir"
RequestExecutionLevel user
BrandingText "${APPNAME} ${APPVER} · автор: ${AUTHOR}"
ShowInstDetails hide
ShowUninstDetails hide

; ---------- оформление ----------
!define MUI_ICON "C:\Users\oleg\.zcode\workspace\draft-3d55a6d5-cde8-4526-b2c9-ab0f5d2e71aa\app-2-2\assets\icon.ico"
!define MUI_UNICON "C:\Users\oleg\.zcode\workspace\draft-3d55a6d5-cde8-4526-b2c9-ab0f5d2e71aa\app-2-2\assets\icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "C:\Users\oleg\.zcode\workspace\draft-3d55a6d5-cde8-4526-b2c9-ab0f5d2e71aa\src-2-1\installer\wizard.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "C:\Users\oleg\.zcode\workspace\draft-3d55a6d5-cde8-4526-b2c9-ab0f5d2e71aa\src-2-1\installer\wizard.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "C:\Users\oleg\.zcode\workspace\draft-3d55a6d5-cde8-4526-b2c9-ab0f5d2e71aa\src-2-1\installer\header.bmp"
!define MUI_HEADERIMAGE_UNBITMAP "C:\Users\oleg\.zcode\workspace\draft-3d55a6d5-cde8-4526-b2c9-ab0f5d2e71aa\src-2-1\installer\header.bmp"
!define MUI_HEADERIMAGE_RIGHT
!define MUI_ABORTWARNING
!define MUI_UNABORTWARNING
!define MUI_COMPONENTSPAGE_SMALLDESC

!define MUI_WELCOMEPAGE_TITLE "Установка ${APPNAME} ${APPVER}"
!define MUI_WELCOMEPAGE_TEXT "Карта сундуков и коллекционных предметов Honkai: Star Rail поверх игры: отслеживание персонажа по мини-карте, отметки найденного, маршрут, радар.$\r$\n$\r$\nПрограмма ставится только для текущего пользователя — права администратора не нужны. Будут созданы ярлыки на рабочем столе и в меню «Пуск», а удалить программу можно из меню «Пуск», из лаунчера или через «Параметры Windows → Приложения».$\r$\n$\r$\nАвтор: ${AUTHOR}$\r$\n$\r$\nНажмите «Далее», чтобы продолжить."
!define MUI_FINISHPAGE_TITLE "${APPNAME} установлен"
!define MUI_FINISHPAGE_TEXT "Программа установлена в:$\r$\n$INSTDIR$\r$\n$\r$\nПри запуске откроется лаунчер: там можно скачать все карты для работы без интернета, запустить оверлей или сразу игру вместе с оверлеем.$\r$\n$\r$\nАвтор: ${AUTHOR}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Запустить ${APPNAME}"
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\README.txt"
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Открыть инструкцию (README)"
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!define MUI_FINISHPAGE_NOREBOOTSUPPORT

!define MUI_UNCONFIRMPAGE_TEXT_TOP "${APPNAME} будет удалён с компьютера. Программа будет закрыта, если она запущена."
!define MUI_UNFINISHPAGE_NOREBOOTSUPPORT

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_COMPONENTS
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH

!insertmacro MUI_LANGUAGE "Russian"

VIProductVersion "${APPVER}.0"
VIAddVersionKey /LANG=${LANG_RUSSIAN} "ProductName" "${APPNAME}"
VIAddVersionKey /LANG=${LANG_RUSSIAN} "CompanyName" "${AUTHOR}"
VIAddVersionKey /LANG=${LANG_RUSSIAN} "LegalCopyright" "© 2026 ${AUTHOR}"
VIAddVersionKey /LANG=${LANG_RUSSIAN} "FileDescription" "Установщик ${APPNAME}"
VIAddVersionKey /LANG=${LANG_RUSSIAN} "FileVersion" "${APPVER}"
VIAddVersionKey /LANG=${LANG_RUSSIAN} "ProductVersion" "${APPVER}"

; ---------- закрыть запущенную программу ----------
!macro CloseApp UN
Function ${UN}CloseApp
  IfFileExists "$INSTDIR\${EXE}" 0 +3
    ExecWait '"$INSTDIR\${EXE}" --quit'
    Sleep 1200
  nsExec::Exec 'taskkill /F /T /IM "${EXE}"'
  Pop $0
  Sleep 300
FunctionEnd
!macroend
!insertmacro CloseApp ""
!insertmacro CloseApp "un."

; ---------- установка ----------
Section "!${APPNAME}" SecMain
  SectionIn RO
  DetailPrint "Закрываю запущенную программу…"
  Call CloseApp
  SetOutPath "$INSTDIR"
  ; обновление: убираем файлы прежней версии (папка — наша, т.к. имя программы добавляется к пути)
  IfFileExists "$INSTDIR\${EXE}" 0 +3
    RMDir /r "$INSTDIR\resources"
    RMDir /r "$INSTDIR\locales"
  File /r "${SRC}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  WriteRegStr HKCU "${APPKEY}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${APPKEY}" "Version" "${APPVER}"
  WriteRegStr HKCU "${REGKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${REGKEY}" "DisplayVersion" "${APPVER}"
  WriteRegStr HKCU "${REGKEY}" "Publisher" "${AUTHOR}"
  WriteRegStr HKCU "${REGKEY}" "Comments" "Карта сундуков Honkai: Star Rail поверх игры"
  WriteRegStr HKCU "${REGKEY}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${REGKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${REGKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${REGKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${REGKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${REGKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${REGKEY}" "EstimatedSize" "$0"
SectionEnd

Section "Ярлык на рабочем столе" SecDesk
  SetOutPath "$INSTDIR"
  ; тихое обновление из программы: ярлык не возвращаем, если игрок его удалил
  ${If} ${Silent}
    IfFileExists "$DESKTOP\${APPNAME}.lnk" 0 deskdone
  ${EndIf}
  CreateShortCut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "Карта сундуков HSR · автор: ${AUTHOR}"
deskdone:
SectionEnd

Section "Ярлыки в меню «Пуск»" SecStart
  SetOutPath "$INSTDIR"
  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "Карта сундуков HSR · автор: ${AUTHOR}"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\${APPNAME} — сразу оверлей.lnk" "$INSTDIR\${EXE}" "--overlay" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "Открыть оверлей без лаунчера"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Удалить ${APPNAME}.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\Uninstall.exe" 0
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Инструкция (README).lnk" "$INSTDIR\README.txt"
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain} "Файлы программы (обязательно)."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesk} "Ярлык для запуска с рабочего стола."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStart} "Папка в меню «Пуск»: запуск, запуск сразу оверлея, удаление, инструкция."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

; ---------- удаление ----------
Section "un.${APPNAME}" UnSecMain
  SectionIn RO
  DetailPrint "Закрываю запущенную программу…"
  Call un.CloseApp
  Delete "$DESKTOP\${APPNAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APPNAME}"
  Delete "$INSTDIR\${EXE}"
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\*.dat"
  Delete "$INSTDIR\*.json"
  Delete "$INSTDIR\LICENSE*"
  Delete "$INSTDIR\version"
  Delete "$INSTDIR\README.txt"
  Delete "$INSTDIR\portable.txt"
  RMDir /r "$INSTDIR\locales"
  RMDir /r "$INSTDIR\resources"
  Delete "$INSTDIR\Uninstall.exe"
  DeleteRegKey HKCU "${REGKEY}"
  DeleteRegKey HKCU "${APPKEY}"
SectionEnd

Section /o "un.Прогресс, настройки и кэш карт" UnSecData
  DetailPrint "Удаляю данные программы…"
  RMDir /r "$APPDATA\${APPNAME}"
  RMDir /r "$LOCALAPPDATA\${APPNAME}"
  RMDir /r "$INSTDIR\userdata"
SectionEnd

Section "-un.finish"
  RMDir "$INSTDIR"
SectionEnd

!insertmacro MUI_UNFUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${UnSecMain} "Файлы программы, ярлыки и записи в реестре."
  !insertmacro MUI_DESCRIPTION_TEXT ${UnSecData} "Полное удаление: отметки найденного, заметки, свои метки, настройки, резервные копии и скачанные карты. Без этой галочки прогресс сохранится для повторной установки."
!insertmacro MUI_UNFUNCTION_DESCRIPTION_END

Function un.onInit
  ; «Удалить программу…» в лаунчере может передать /DATA — тогда галочка полного удаления стоит сразу
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/DATA" $R1
  ${IfNot} ${Errors}
    !insertmacro SelectSection ${UnSecData}
  ${EndIf}
FunctionEnd

; ---------- тихое обновление из программы: запускаем новую версию ----------
Function .onInstSuccess
  ${If} ${Silent}
    Exec '"$INSTDIR\${EXE}" --updated'
  ${EndIf}
FunctionEnd

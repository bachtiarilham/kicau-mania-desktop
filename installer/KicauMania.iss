#ifndef AppVersion
  #error AppVersion is required
#endif
#ifndef Payload
  #error Payload is required
#endif
#ifndef InstallerOutput
  #error InstallerOutput is required
#endif

[Setup]
AppId=KicauMania.Desktop
AppName=Kicau Mania
AppVersion={#AppVersion}
AppPublisher=Kicau Mania
DefaultDirName={localappdata}\Programs\KicauMania
DefaultGroupName=Kicau Mania
DisableDirPage=yes
DisableProgramGroupPage=yes
AllowNoIcons=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
CloseApplications=no
RestartApplications=no
OutputDir={#InstallerOutput}
OutputBaseFilename=KicauMania-Setup-{#AppVersion}-x64
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern
SetupMutex=KicauMania.Desktop.Setup
UninstallDisplayIcon={app}\versions\{#AppVersion}\kicau-mania-desktop.exe

[Languages]
Name: "indonesian"; MessagesFile: "compiler:Default.isl"

[Messages]
ButtonNext=&Lanjut >
ButtonBack=< &Kembali
ButtonInstall=&Pasang
ButtonCancel=Batal
ButtonFinish=Selesai
ReadyLabel1=Setup siap memasang Kicau Mania di PC ini.
FinishedHeading=Pemasangan selesai
SetupWindowTitle=Pasang %1

[Files]
Source: "{#Payload}\setup-config.exe"; Flags: dontcopy
Source: "{#Payload}\setup-config.exe"; DestDir: "{app}"; DestName: "maintenance.exe"; Flags: ignoreversion
Source: "{#Payload}\desktop\kicau-mania-desktop.exe"; DestDir: "{app}\versions\{#AppVersion}"; Flags: ignoreversion
Source: "{#Payload}\desktop\installed-runtime"; DestDir: "{app}\versions\{#AppVersion}"; Flags: ignoreversion
Source: "{#Payload}\desktop\vlc\*"; DestDir: "{app}\versions\{#AppVersion}\vlc"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "{#Payload}\local-app\*"; DestDir: "{app}\versions\{#AppVersion}\local-app"; Flags: recursesubdirs createallsubdirs ignoreversion; Check: InstallLocalApp

[Icons]
Name: "{group}\Kicau Mania"; Filename: "{app}\versions\{#AppVersion}\kicau-mania-desktop.exe"; WorkingDir: "{app}\versions\{#AppVersion}"

[Run]
Filename: "{app}\versions\{#AppVersion}\kicau-mania-desktop.exe"; Description: "Buka Kicau Mania"; Flags: nowait postinstall skipifsilent

[Code]
var
  ExistingRole: Integer;
  RolePage: TInputOptionWizardPage;
  JudgePage, PortPage: TInputQueryWizardPage;
  ArenaPage: TInputDirWizardPage;
  Helper, ErrorFile: String;

function SelectedMode: String;
begin
  if ExistingRole = 10 then Result := 'local'
  else if ExistingRole = 11 then Result := 'preserve'
  else if RolePage.SelectedValueIndex = 0 then Result := 'local'
  else if (ExistingRole = 12) and (RolePage.SelectedValueIndex = 2) then Result := 'preserve'
  else Result := 'connect';
end;

function InstallLocalApp: Boolean;
begin
  Result := SelectedMode = 'local';
end;

function CallHelper(Arguments: String; var Code: Integer): Boolean;
begin
  Result := Exec(Helper, Arguments, '', SW_HIDE, ewWaitUntilTerminated, Code);
end;

function QuoteArg(Value: String): String;
begin
  if (Length(Value) > 0) and (Value[Length(Value)] = '\') then Value := Value + '.';
  Result := '"' + Value + '"';
end;

function Configure(Action: String): String;
var
  Code: Integer;
  Mode, Host, APIPort, RTSPPort, Folder: String;
  MessageText: AnsiString;
begin
  Result := '';
  if (ExistingRole = 10) or (ExistingRole = 11) then exit;
  Mode := SelectedMode;
  Host := Trim(JudgePage.Values[0]);
  APIPort := Trim(PortPage.Values[0]);
  RTSPPort := Trim(PortPage.Values[1]);
  Folder := Trim(ArenaPage.Values[0]);
  if Mode <> 'local' then Folder := '';
  if Mode <> 'connect' then Host := '';
  if (Pos('"', Host + APIPort + RTSPPort + Folder) > 0) then begin
    Result := 'Alamat atau folder tidak valid.';
    exit;
  end;
  DeleteFile(ErrorFile);
  if not CallHelper(Action + ' ' + QuoteArg(ErrorFile) + ' ' + Mode + ' ' +
    QuoteArg(Host) + ' ' + QuoteArg(APIPort) + ' ' + QuoteArg(RTSPPort) + ' ' + QuoteArg(Folder), Code) or (Code <> 0) then begin
    if LoadStringFromFile(ErrorFile, MessageText) then Result := String(MessageText)
    else Result := 'Pengaturan Local App tidak dapat diproses. Periksa akses ke AppData.';
  end;
end;

procedure InitializeWizard;
var
  RequestedRole: String;
begin
  ExtractTemporaryFile('setup-config.exe');
  Helper := ExpandConstant('{tmp}\setup-config.exe');
  ErrorFile := ExpandConstant('{tmp}\setup-config-error.txt');
  if not CallHelper('inspect', ExistingRole) or
    ((ExistingRole <> 0) and (ExistingRole <> 10) and (ExistingRole <> 11) and (ExistingRole <> 12)) then
    RaiseException('Pengaturan Kicau Mania yang tersimpan tidak dapat dibaca.');

  RolePage := CreateInputOptionPage(wpSelectDir, 'Peran PC', 'Pilih peran PC di arena',
    'Satu arena biasanya memiliki satu Server Arena.', True, False);
  RolePage.Add('Server Arena — jalankan Desktop dan Local App');
  RolePage.Add('PC Juri — sambungkan ke Server Arena');
  if ExistingRole = 12 then begin
    RolePage.Add('Gunakan alamat dan pengaturan yang sudah tersimpan');
    RolePage.SelectedValueIndex := 2;
  end else RolePage.SelectedValueIndex := 1;

  JudgePage := CreateInputQueryPage(RolePage.ID, 'Server Arena', 'Alamat jaringan',
    'Masukkan satu IP dari pengaturan Server Arena. IP tetap disimpan jika server sedang offline.');
  JudgePage.Add('IP Server Arena:', False);

  ArenaPage := CreateInputDirPage(JudgePage.ID, 'Local App', 'Konfigurasi arena',
    'Kosongkan folder untuk arena baru. Untuk arena lama, pilih folder yang memuat konfigurasi .env Local App.',
    False, '');
  ArenaPage.Add('Folder Local App lama (opsional):');

  PortPage := CreateInputQueryPage(ArenaPage.ID, 'Pengaturan lanjutan', 'Port koneksi',
    'Gunakan port bawaan kecuali Local App di cabang memakai port khusus.');
  PortPage.Add('Port API:', False);
  PortPage.Add('Port RTSP:', False);
  PortPage.Values[0] := ExpandConstant('{param:APIPORT|8090}');
  PortPage.Values[1] := ExpandConstant('{param:RTSPPORT|8554}');
  JudgePage.Values[0] := ExpandConstant('{param:SERVERIP|}');
  ArenaPage.Values[0] := ExpandConstant('{param:ENGINEFOLDER|}');

  RequestedRole := Lowercase(ExpandConstant('{param:ROLE|}'));
  if RequestedRole = 'server' then RolePage.SelectedValueIndex := 0
  else if RequestedRole = 'judge' then RolePage.SelectedValueIndex := 1;
  if WizardSilent and (ExistingRole = 0) and (RequestedRole <> 'server') and (RequestedRole <> 'judge') then
    RaiseException('Untuk instalasi senyap pertama, tentukan /ROLE=server atau /ROLE=judge.');
end;

function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := False;
  if (PageID = RolePage.ID) or (PageID = JudgePage.ID) or
    (PageID = ArenaPage.ID) or (PageID = PortPage.ID) then begin
    Result := (ExistingRole = 10) or (ExistingRole = 11) or
      ((PageID = JudgePage.ID) and (SelectedMode <> 'connect')) or
      ((PageID = ArenaPage.ID) and (SelectedMode <> 'local')) or
      ((PageID = PortPage.ID) and (SelectedMode = 'preserve'));
  end;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
begin
  Result := Configure('check');
  if Result <> '' then exit;
  if not CallHelper('busy ' + QuoteArg(ExpandConstant('{app}\versions\{#AppVersion}')), Code) or (Code <> 0) then
    Result := 'Versi yang sama sedang digunakan atau statusnya tidak dapat diperiksa. Tutup versi itu dan ulangi pemasangan.';
end;

procedure CurStepChanged(Step: TSetupStep);
var
  Error: String;
begin
  if Step = ssPostInstall then begin
    Error := Configure('apply');
    if Error <> '' then RaiseException(Error);
  end;
end;

function InitializeUninstall: Boolean;
var
  Code: Integer;
begin
  Result := Exec(ExpandConstant('{app}\maintenance.exe'),
    'busy ' + QuoteArg(ExpandConstant('{app}\versions')), '', SW_HIDE, ewWaitUntilTerminated, Code) and (Code = 0);
  if not Result then
    SuppressibleMsgBox('Tutup Desktop dan hentikan Local App yang dipasang oleh installer sebelum menghapus program. Data arena tetap tersimpan.',
      mbError, MB_OK, IDOK);
end;


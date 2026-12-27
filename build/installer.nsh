# Custom NSIS file removal macro for Kairos
# Preserves $INSTDIR\KairosData (user accounts, projects, PDFs, avatars, wallpapers)
# across every auto-update and reinstall!

!macro customRemoveFiles
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  RMDir /r "$INSTDIR\swiftshader"
  Delete "$INSTDIR\*.exe"
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\*.dat"
  Delete "$INSTDIR\*.json"
  Delete "$INSTDIR\*.ico"
  Delete "$INSTDIR\*.txt"
  Delete "$INSTDIR\LICENSE*"
  # Only removes $INSTDIR itself if it is completely empty (i.e. no KairosData inside)
  RMDir "$INSTDIR"
!macroend

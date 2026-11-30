# NOTYi Studio (desktop shell)
A thin Windows/Mac window around the published StoryLab page. StoryLab updates need no reinstall.

Release a new shell version: bump "version" in package.json, commit, then `git tag v1.0.1 && git push --tags`.
GitHub builds the Windows installer and Mac dmg and attaches them to the release.
Set "updateRepo" in config.json to "owner/repo" so the app tells people when a new version exists.
Mac (unsigned): first open = right-click the app > Open.

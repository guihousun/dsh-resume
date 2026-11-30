/* 模板用的最小编辑器：只演示「保存走插件预览」这条链路。 */
(function () {
  var data = (typeof window !== 'undefined' && window.resumeData) || {};
  var basics = data.basics || {};

  function text(id, value) {
    var node = document.getElementById(id);
    if (node) node.textContent = value || '';
  }

  text('name', basics.name);
  text('intent', basics.intent);

  var list = document.getElementById('education');
  if (list && Array.isArray(data.education)) {
    data.education.forEach(function (item) {
      var li = document.createElement('li');
      li.textContent = [item.school, item.degree, item.period].filter(Boolean).join(' · ');
      list.appendChild(li);
    });
  }

  var button = document.getElementById('save');
  var status = document.getElementById('status');
  if (!button) return;

  button.addEventListener('click', function () {
    button.disabled = true;
    if (status) status.textContent = '正在写入…';
    fetch('/api/resume-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resumeData: window.resumeData })
    })
      .then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (payload) {
          if (status) {
            status.textContent = response.ok
              ? '已写入，备份 ' + (payload.backup || '—')
              : '未写入：' + (payload.error || response.status);
          }
        });
      })
      .catch(function (error) {
        if (status) status.textContent = '未写入：' + error.message;
      })
      .then(function () { button.disabled = false; });
  });
})();
